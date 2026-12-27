-- Expose only the coordinates already entered by professionals so the client can calculate nearby distances.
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
