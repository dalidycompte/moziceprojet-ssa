-- ============================================================
-- Gestion des comptes utilisateurs (admin) + signalement visiteur
--
-- 1. Colonnes de modération sur profiles :
--    - banned_at / ban_reason : bannissement (distinct de la suspension
--      temporaire is_suspended), avec motif éventuel.
--    - suspended_at / suspension_reason : traçabilité de la suspension.
-- 2. Un utilisateur ne peut pas modifier lui-même son statut de
--    bannissement (la policy d'auto-modification épingle aussi banned_at).
-- 3. Signalement d'annonce ouvert aux visiteurs (anon, reporter_id NULL)
--    comme aux utilisateurs connectés ; lecture toujours réservée au
--    reporter connecté et aux administrateurs.
-- 4. Visibilité publique : une annonce publiée n'est visible que si
--    l'établissement est visible ET que son propriétaire n'est ni
--    suspendu ni banni.
-- 5. Garde-fou : un propriétaire suspendu ou banni ne peut plus créer
--    ni modifier ses établissements/annonces (les administrateurs et
--    les suppressions restent possibles).
-- ============================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz,
  ADD COLUMN IF NOT EXISTS suspension_reason text,
  ADD COLUMN IF NOT EXISTS banned_at timestamptz,
  ADD COLUMN IF NOT EXISTS ban_reason text;

-- Horodatage de bannissement courant d'un utilisateur (pour les policies).
CREATE OR REPLACE FUNCTION public.get_user_banned_at(uid uuid)
RETURNS timestamptz
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT banned_at FROM public.profiles WHERE id = uid;
$$;

-- Un compte banni ne peut pas se dé-bannir lui-même via l'API :
-- la policy d'auto-modification épingle désormais aussi banned_at.
DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role IS NOT DISTINCT FROM public.get_user_role(auth.uid())
    AND is_suspended IS NOT DISTINCT FROM public.get_user_suspended(auth.uid())
    AND banned_at IS NOT DISTINCT FROM public.get_user_banned_at(auth.uid())
  );

-- Signalement par un visiteur non connecté (reporter_id NULL) ou connecté.
-- Insertion uniquement, statut initial imposé, motif obligatoire.
DROP POLICY IF EXISTS "Users create reports" ON public.reports;
DROP POLICY IF EXISTS "Anyone can create a report" ON public.reports;
CREATE POLICY "Anyone can create a report" ON public.reports
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    (reporter_id IS NULL OR reporter_id = auth.uid())
    AND status = 'pending'
    AND listing_id IS NOT NULL
    AND length(trim(reason)) >= 3
  );

-- Visibilité publique d'un établissement : mode gratuit OU abonnement
-- essai/actif non expiré, ET propriétaire ni suspendu ni banni.
CREATE OR REPLACE FUNCTION public.business_is_visible(bid uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT
    (
      COALESCE((SELECT s.value #>> '{}' = 'free' FROM public.platform_settings s WHERE s.key = 'platform_mode'), false)
      OR EXISTS (
        SELECT 1 FROM public.subscriptions sub
        WHERE sub.business_id = bid
          AND sub.status IN ('trial', 'active')
          AND sub.expires_at > now()
      )
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT b.owner_id FROM public.businesses b WHERE b.id = bid)
        AND (p.is_suspended OR p.banned_at IS NOT NULL)
    );
$$;

-- Garde-fou : le propriétaire sanctionné (suspendu/banni) ne peut plus
-- créer ni modifier ses établissements ou annonces. Ne s'applique pas
-- aux administrateurs (auth.uid() différent du propriétaire) ni aux
-- suppressions, afin de ne pas empêcher la modération/nettoyage admin.
CREATE OR REPLACE FUNCTION public.guard_sanctioned_owner() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  owner uuid;
  sanctioned boolean;
BEGIN
  owner := NEW.owner_id;
  IF owner IS NULL OR auth.uid() IS NULL OR auth.uid() <> owner THEN
    RETURN NEW;
  END IF;
  SELECT COALESCE(p.is_suspended OR p.banned_at IS NOT NULL, false)
    INTO sanctioned
    FROM public.profiles p
   WHERE p.id = owner;
  IF sanctioned THEN
    RAISE EXCEPTION 'Compte suspendu ou banni : action impossible.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS listings_guard_sanctioned_owner ON public.listings;
CREATE TRIGGER listings_guard_sanctioned_owner
  BEFORE INSERT OR UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.guard_sanctioned_owner();

DROP TRIGGER IF EXISTS businesses_guard_sanctioned_owner ON public.businesses;
CREATE TRIGGER businesses_guard_sanctioned_owner
  BEFORE INSERT OR UPDATE ON public.businesses
  FOR EACH ROW EXECUTE FUNCTION public.guard_sanctioned_owner();
