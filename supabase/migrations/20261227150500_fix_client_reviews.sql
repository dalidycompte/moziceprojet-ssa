-- Correction : un client (visiteur anonyme ou utilisateur connecté) ne
-- pouvait pas envoyer d'avis sur une publication.
--
-- Cause : après l'insertion de l'avis, le déclencheur reviews_sync_rating
-- recalcule rating_avg / reviews_count en mettant à jour la ligne
-- listings. Cette mise à jour déclenchait à son tour la garde
-- enforce_listing_country_integrity, qui exige un propriétaire ou un
-- administrateur authentifié et rejetait donc toute la transaction
-- ("Authenticated owner or administrator required for listing writes").
--
-- Correctif : pendant le seul recalcul interne des compteurs, la fonction
-- sync_listing_rating positionne un contexte de session système
-- (app.mozice_system_write = 'rating_sync'). La garde autorise alors
-- uniquement cette mise à jour précise : seuls rating_avg et
-- reviews_count peuvent changer, et l'appelant ne peut pas définir ce
-- contexte lui-même via PostgREST (les paramètres app.* personnalisés
-- sont refusés aux rôles anon/authenticated par Supabase). Toute autre
-- écriture directe sur listings reste soumise à la garde initiale.

CREATE OR REPLACE FUNCTION public.sync_listing_rating()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE lid uuid;
BEGIN
  lid := COALESCE(NEW.listing_id, OLD.listing_id);
  PERFORM set_config('app.mozice_system_write', 'rating_sync', true);
  UPDATE public.listings l SET
    rating_avg = COALESCE((SELECT ROUND(AVG(r.rating)::numeric, 2) FROM public.reviews r WHERE r.listing_id = lid AND r.is_approved), 0),
    reviews_count = (SELECT COUNT(*) FROM public.reviews r WHERE r.listing_id = lid AND r.is_approved)
  WHERE l.id = lid;
  PERFORM set_config('app.mozice_system_write', '', true);
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_listing_country_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  actor uuid;
  account_country text;
  business_country text;
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- Mise à jour système interne déclenchée par un avis client : seuls les
  -- compteurs de note recalculés par sync_listing_rating sont autorisés.
  IF TG_OP = 'UPDATE'
     AND current_setting('app.mozice_system_write', true) = 'rating_sync'
     AND NEW.owner_id IS NOT DISTINCT FROM OLD.owner_id
     AND NEW.business_id IS NOT DISTINCT FROM OLD.business_id
     AND NEW.country_code IS NOT DISTINCT FROM OLD.country_code
     AND NEW.title IS NOT DISTINCT FROM OLD.title
     AND NEW.description IS NOT DISTINCT FROM OLD.description
     AND NEW.status IS NOT DISTINCT FROM OLD.status
     AND NEW.price_hour IS NOT DISTINCT FROM OLD.price_hour
     AND NEW.price_day IS NOT DISTINCT FROM OLD.price_day
     AND NEW.price_night IS NOT DISTINCT FROM OLD.price_night
     AND NEW.price_week IS NOT DISTINCT FROM OLD.price_week
     AND NEW.price_month IS NOT DISTINCT FROM OLD.price_month
     AND NEW.price_sejour IS NOT DISTINCT FROM OLD.price_sejour
     AND NEW.video_url IS NOT DISTINCT FROM OLD.video_url
     AND NEW.views_count IS NOT DISTINCT FROM OLD.views_count
     AND NEW.phone_clicks IS NOT DISTINCT FROM OLD.phone_clicks
     AND NEW.whatsapp_clicks IS NOT DISTINCT FROM OLD.whatsapp_clicks
  THEN
    RETURN NEW;
  END IF;

  actor := auth.uid();
  IF actor IS NULL THEN
    RAISE EXCEPTION 'Authenticated owner or administrator required for listing writes'
      USING ERRCODE = '42501';
  END IF;

  IF public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.businesses AS b
    WHERE b.id = NEW.business_id AND b.owner_id = actor
  ) THEN
    RAISE EXCEPTION 'Listing business must belong to the authenticated user'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.owner_id IS DISTINCT FROM actor THEN
    RAISE EXCEPTION 'Listing owner must match the authenticated user'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT p.country_code INTO account_country
    FROM public.profiles AS p
    WHERE p.id = actor;
    SELECT b.country_code INTO business_country
    FROM public.businesses AS b
    WHERE b.id = NEW.business_id AND b.owner_id = actor;
    IF account_country IS NULL
       OR NEW.country_code IS DISTINCT FROM account_country
       OR business_country IS DISTINCT FROM account_country THEN
      RAISE EXCEPTION 'New listing and business country must match the seller account country'
        USING ERRCODE = '23514';
    END IF;
  ELSE
    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id OR NEW.business_id IS DISTINCT FROM OLD.business_id THEN
      RAISE EXCEPTION 'Listing owner and business can only be changed by an administrator'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.country_code IS DISTINCT FROM OLD.country_code THEN
      RAISE EXCEPTION 'Listing country can only be changed by an administrator'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
