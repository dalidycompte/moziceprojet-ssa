-- La garde enforce_listing_country_integrity autorise le contexte
-- système interne (app.mozice_system_write = 'rating_sync') uniquement
-- lorsque les champs métier sensibles restent inchangés ; seuls les
-- compteurs internes (rating_avg, reviews_count, views_count,
-- phone_clicks, whatsapp_clicks) peuvent évoluer pendant ce passage.
-- Toute écriture directe d'un client sur une annonce reste rejetée.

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
  THEN
    RETURN NEW;
  END IF;
  actor := auth.uid();
  IF actor IS NULL THEN
    RAISE EXCEPTION 'Authenticated owner or administrator required for listing writes' USING ERRCODE = '42501';
  END IF;
  IF public.is_admin() THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.businesses AS b WHERE b.id = NEW.business_id AND b.owner_id = actor) THEN
    RAISE EXCEPTION 'Listing business must belong to the authenticated user' USING ERRCODE = '42501';
  END IF;
  IF NEW.owner_id IS DISTINCT FROM actor THEN
    RAISE EXCEPTION 'Listing owner must match the authenticated user' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'INSERT' THEN
    SELECT p.country_code INTO account_country FROM public.profiles AS p WHERE p.id = actor;
    SELECT b.country_code INTO business_country FROM public.businesses AS b WHERE b.id = NEW.business_id AND b.owner_id = actor;
    IF account_country IS NULL OR NEW.country_code IS DISTINCT FROM account_country OR business_country IS DISTINCT FROM account_country THEN
      RAISE EXCEPTION 'New listing and business country must match the seller account country' USING ERRCODE = '23514';
    END IF;
  ELSE
    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id OR NEW.business_id IS DISTINCT FROM OLD.business_id THEN
      RAISE EXCEPTION 'Listing owner and business can only be changed by an administrator' USING ERRCODE = '42501';
    END IF;
    IF NEW.country_code IS DISTINCT FROM OLD.country_code THEN
      RAISE EXCEPTION 'Listing country can only be changed by an administrator' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
