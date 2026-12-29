-- Compteurs réels, pseudonymes et dédupliqués, et date serveur de première publication.
-- La règle de vue est commune à la page détail et au démarrage d'une vidéo :
-- au plus une vue par annonce et par visiteur sur une fenêtre glissante de 30 minutes.
-- Les horodatages historiques de publication ne peuvent pas être reconstitués avec
-- exactitude; published_at reste NULL pour les annonces déjà publiées avant cette migration.

ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS published_at timestamptz;

ALTER TABLE public.listing_events
  ADD COLUMN IF NOT EXISTS visitor_id uuid;

CREATE INDEX IF NOT EXISTS listing_events_anon_listing_view_idx
  ON public.listing_events (listing_id, visitor_id, created_at DESC)
  WHERE event_type = 'listing_view' AND visitor_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS listing_events_user_listing_view_idx
  ON public.listing_events (listing_id, viewer_id, created_at DESC)
  WHERE event_type = 'listing_view' AND viewer_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.set_listing_published_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'published' THEN
      NEW.published_at := statement_timestamp();
    ELSE
      NEW.published_at := NULL;
    END IF;
    RETURN NEW;
  END IF;

  -- Champ réservé au serveur : une mise à jour client ne peut ni antidater,
  -- ni effacer ni remplacer l’horodatage déjà enregistré.
  NEW.published_at := OLD.published_at;
  IF OLD.published_at IS NULL AND NEW.status = 'published' THEN
    NEW.published_at := statement_timestamp();
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS listings_set_published_at ON public.listings;
CREATE TRIGGER listings_set_published_at
  BEFORE INSERT OR UPDATE OF status, published_at ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.set_listing_published_at();

CREATE OR REPLACE FUNCTION public.track_listing_view(
  p_listing_id uuid,
  p_visitor_id uuid
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_viewer_id uuid := auth.uid();
  v_anonymous_key uuid;
  v_identity uuid;
  v_business_id uuid;
  v_views_count integer;
BEGIN
  IF v_viewer_id IS NULL THEN
    IF p_visitor_id IS NULL THEN
      RETURN NULL;
    END IF;
    -- Identifiant aléatoire déjà propre à un navigateur, dérivé par annonce
    -- pour empêcher de relier les consultations de plusieurs annonces.
    v_anonymous_key := md5(p_listing_id::text || ':' || p_visitor_id::text)::uuid;
    v_identity := v_anonymous_key;
  ELSE
    v_identity := v_viewer_id;
  END IF;

  IF NOT public.listing_is_public(p_listing_id) THEN
    RETURN NULL;
  END IF;

  -- Sérialise les ouvertures simultanées du même visiteur sur la même annonce.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('listing-view:' || p_listing_id::text || ':' || v_identity::text, 0)
  );

  SELECT l.business_id, l.views_count
    INTO v_business_id, v_views_count
    FROM public.listings l
   WHERE l.id = p_listing_id
     AND public.listing_is_public(l.id);
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.listing_events e
     WHERE e.listing_id = p_listing_id
       AND e.event_type = 'listing_view'
       AND e.created_at > statement_timestamp() - interval '30 minutes'
       AND (
         (v_viewer_id IS NOT NULL AND e.viewer_id = v_viewer_id)
         OR (v_viewer_id IS NULL AND e.visitor_id = v_anonymous_key)
       )
  ) THEN
    RETURN v_views_count;
  END IF;

  INSERT INTO public.listing_events (listing_id, business_id, event_type, viewer_id, visitor_id)
  VALUES (
    p_listing_id,
    v_business_id,
    'listing_view',
    v_viewer_id,
    CASE WHEN v_viewer_id IS NULL THEN v_anonymous_key ELSE NULL END
  );

  PERFORM set_config('app.mozice_system_write', 'rating_sync', true);
  UPDATE public.listings
     SET views_count = COALESCE(views_count, 0) + 1
   WHERE id = p_listing_id
   RETURNING views_count INTO v_views_count;
  PERFORM set_config('app.mozice_system_write', '', true);

  RETURN v_views_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.track_listing_view(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.track_listing_view(uuid, uuid) TO anon, authenticated;

-- Ajout en dernière position pour préserver les colonnes et dépendances existantes de la vue.
CREATE OR REPLACE VIEW public.public_listings
WITH (security_invoker = true)
AS
SELECT
  l.id, l.business_id, l.owner_id, l.category, l.title, l.description,
  l.city, l.district, l.street, l.address, l.phone, l.whatsapp,
  l.latitude, l.longitude, l.maps_url, l.price_hour, l.price_day,
  l.price_night, l.price_week, l.price_month, l.price_sejour, l.currency,
  l.amenities, l.services, l.bedrooms, l.bathrooms, l.seats,
  l.transmission, l.vehicle_brand, l.vehicle_model, l.vehicle_year,
  l.with_driver, l.conditions, l.opening_hours, l.status, l.rejection_reason,
  l.is_sponsored, l.is_verified, l.views_count, l.phone_clicks,
  l.whatsapp_clicks, l.rating_avg, l.reviews_count, l.created_at,
  l.updated_at, l.video_url, l.price_from, l.fuel_type, l.vehicle_body_type,
  l.rental_availability, l.country_code, l.apartment_variant,
  l.simple_property_type, l.deposit_months, l.living_rooms, l.agency_fee,
  l.restaurant_variant, b.name AS business_name,
  (SELECT li.url FROM public.listing_images li
    WHERE li.listing_id = l.id AND public.listing_is_public(l.id)
    ORDER BY li.sort_order, li.created_at LIMIT 1) AS image_url,
  l.published_at
FROM public.listings l
JOIN public.businesses b ON b.id = l.business_id
WHERE public.listing_is_public(l.id);

GRANT SELECT ON public.public_listings TO anon, authenticated;
