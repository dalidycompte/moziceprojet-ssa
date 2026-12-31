-- Resynchronise la visibilité des vidéos dès qu'un abonnement change.
--
-- Contexte : `videos.is_active` est dénormalisé et n'était recalculé que par
-- le trigger `listings_sync_video` (déclenché par les modifications de
-- l'annonce). Quand l'administrateur prolongeait un abonnement expiré
-- (mise à jour de `subscriptions` uniquement), l'annonce redevenait publique
-- via `listing_is_public` mais `is_active` pouvait rester périmé, d'où des
-- vidéos revenues à l'accueil sans leurs annonces (et inversement).
--
-- Correctif : trigger AFTER INSERT/UPDATE/DELETE sur `subscriptions` qui
-- recalcule `is_active` pour toutes les vidéos de l'établissement concerné,
-- en réutilisant exactement la même règle que l'annonce
-- (`listing_is_public`). Aucune donnée vidéo n'est supprimée ni modifiée
-- hormis le drapeau de visibilité et `updated_at`.

CREATE OR REPLACE FUNCTION public.sync_videos_for_business_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_business_id uuid;
BEGIN
  v_business_id := COALESCE(NEW.business_id, OLD.business_id);

  UPDATE public.videos v
  SET is_active = public.listing_is_public(v.listing_id),
      updated_at = now()
  FROM public.listings l
  WHERE l.id = v.listing_id
    AND l.business_id = v_business_id;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS subscriptions_sync_videos ON public.subscriptions;
CREATE TRIGGER subscriptions_sync_videos
  AFTER INSERT OR UPDATE OF status, expires_at, business_id OR DELETE
  ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.sync_videos_for_business_change();

-- Resynchronisation immédiate des vidéos existantes.
UPDATE public.videos v
SET is_active = public.listing_is_public(v.listing_id),
    updated_at = now()
FROM public.listings l
WHERE l.id = v.listing_id;
