ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS apartment_variant text,
  ADD COLUMN IF NOT EXISTS simple_property_type text,
  ADD COLUMN IF NOT EXISTS deposit_months integer,
  ADD COLUMN IF NOT EXISTS living_rooms integer,
  ADD COLUMN IF NOT EXISTS agency_fee numeric(12,2),
  ADD COLUMN IF NOT EXISTS restaurant_variant text;

ALTER TABLE public.listings
  DROP CONSTRAINT IF EXISTS listings_apartment_variant_check,
  DROP CONSTRAINT IF EXISTS listings_simple_property_type_check,
  DROP CONSTRAINT IF EXISTS listings_deposit_months_check,
  DROP CONSTRAINT IF EXISTS listings_living_rooms_check,
  DROP CONSTRAINT IF EXISTS listings_agency_fee_check,
  DROP CONSTRAINT IF EXISTS listings_restaurant_variant_check;

ALTER TABLE public.listings
  ADD CONSTRAINT listings_apartment_variant_check
    CHECK (apartment_variant IS NULL OR apartment_variant IN ('residential', 'simple')),
  ADD CONSTRAINT listings_simple_property_type_check
    CHECK (simple_property_type IS NULL OR simple_property_type IN ('house', 'studio', 'office')),
  ADD CONSTRAINT listings_deposit_months_check
    CHECK (deposit_months IS NULL OR deposit_months BETWEEN 1 AND 10),
  ADD CONSTRAINT listings_living_rooms_check
    CHECK (living_rooms IS NULL OR living_rooms >= 0),
  ADD CONSTRAINT listings_agency_fee_check
    CHECK (agency_fee IS NULL OR agency_fee >= 0),
  ADD CONSTRAINT listings_restaurant_variant_check
    CHECK (restaurant_variant IS NULL OR restaurant_variant IN ('restaurant', 'bakery'));

CREATE INDEX IF NOT EXISTS listings_apartment_variant_idx
  ON public.listings (category, apartment_variant);
CREATE INDEX IF NOT EXISTS listings_restaurant_variant_idx
  ON public.listings (category, restaurant_variant);

DROP VIEW IF EXISTS public.public_listings;
CREATE VIEW public.public_listings WITH (security_invoker = true) AS
 SELECT l.id, l.business_id, l.owner_id, l.category, l.title, l.description,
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
      ORDER BY li.sort_order, li.created_at LIMIT 1) AS image_url
   FROM public.listings l
   JOIN public.businesses b ON b.id = l.business_id
  WHERE public.listing_is_public(l.id);
GRANT SELECT ON public.public_listings TO anon, authenticated;
