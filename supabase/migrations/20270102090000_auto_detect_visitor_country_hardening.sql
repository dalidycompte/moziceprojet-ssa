-- Détection automatique du pays des visiteurs et des utilisateurs (durcissement)
--
-- Contexte : le frontend détecte le pays du visiteur via une cascade de
-- services GeoIP et appelle record_visitor_country(p_country_code, p_visitor_id)
-- à chaque visite. Cette migration rend cet enregistrement plus robuste :
--
-- 1. p_visitor_id est validé (non nul, UUID bien formé) : un appel sans
--    identifiant de visiteur ne doit pas polluer les statistiques.
-- 2. Le code pays est normalisé (majuscules, espaces) avant le contrôle
--    d'existence dans la table countries.
-- 3. Quand un utilisateur connecté visite Mozice depuis un pays différent
--    de celui de son profil, son profil est aligné sur le pays détecté.
--    C'est le pendant serveur de la synchronisation faite par le frontend :
--    il couvre les sessions déjà ouvertes et les anciens builds de
--    l'application qui ne mettent pas à jour profiles.country_code.
--    Le pays d'un profil n'est jamais modifié pour un simple visiteur
--    anonyme (user_id NULL), et un profil d'administrateur n'est jamais
--    réécrit automatiquement.
--
-- Aucune adresse IP n'est stockée : seul le code pays estimé est conservé,
-- dans visitor_country_events (statistiques agrégées, lecture admin only).

CREATE OR REPLACE FUNCTION public.record_visitor_country(p_country_code text, p_visitor_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_country_code text := upper(trim(coalesce(p_country_code, '')));
  v_user_id uuid := auth.uid();
BEGIN
  -- Identifiant de visiteur obligatoire et code pays ISO à deux lettres.
  IF p_visitor_id IS NULL OR v_country_code !~ '^[A-Z]{2}$' THEN
    RETURN;
  END IF;

  -- Le pays doit exister dans le référentiel Mozice (53 pays africains).
  IF NOT EXISTS (SELECT 1 FROM public.countries WHERE code = v_country_code) THEN
    RETURN;
  END IF;

  INSERT INTO public.visitor_country_events (event_date, visitor_id, country_code, user_id)
  VALUES (timezone('UTC', now())::date, p_visitor_id, v_country_code, v_user_id)
  ON CONFLICT (event_date, visitor_id) DO UPDATE
    SET country_code = EXCLUDED.country_code,
        user_id = COALESCE(EXCLUDED.user_id, public.visitor_country_events.user_id);

  -- Utilisateur connecté : aligner le pays du profil sur le pays détecté
  -- lors de cette visite (voyage, changement de réseau, VPN…). Les profils
  -- administrateurs ne sont jamais modifiés automatiquement.
  IF v_user_id IS NOT NULL THEN
    UPDATE public.profiles
    SET country_code = v_country_code, updated_at = now()
    WHERE id = v_user_id
      AND country_code IS DISTINCT FROM v_country_code
      AND role <> 'admin'::public.user_role;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.record_visitor_country(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_visitor_country(text, uuid) TO anon, authenticated;

COMMENT ON FUNCTION public.record_visitor_country(text, uuid) IS
  'Enregistre le pays détecté du visiteur (statistiques agrégées, sans IP) et aligne le pays du profil des utilisateurs connectés non-admin.';
