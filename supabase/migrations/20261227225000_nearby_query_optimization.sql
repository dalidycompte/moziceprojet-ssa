-- Keep the proximity query indexable and move distance filtering to PostgreSQL.
CREATE INDEX IF NOT EXISTS listings_nearby_coordinates_idx
  ON public.listings (latitude, longitude)
  WHERE latitude IS NOT NULL
    AND longitude IS NOT NULL
    AND status = 'published';

CREATE OR REPLACE FUNCTION public.fetch_nearby_public_listings(
  p_lat double precision,
  p_lng double precision,
  p_radius_km double precision DEFAULT 100,
  p_category public.account_type DEFAULT NULL,
  p_country_code text DEFAULT NULL,
  p_city text DEFAULT NULL,
  p_limit integer DEFAULT 60
)
RETURNS SETOF public.public_listings
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT pl.*
  FROM public.public_listings AS pl
  WHERE pl.latitude IS NOT NULL
    AND pl.longitude IS NOT NULL
    AND (p_category IS NULL OR pl.category = p_category)
    AND (p_country_code IS NULL OR pl.country_code = p_country_code)
    AND (p_city IS NULL OR pl.city = p_city)
    AND pl.latitude BETWEEN p_lat - (p_radius_km / 111.045)
                        AND p_lat + (p_radius_km / 111.045)
    AND pl.longitude BETWEEN p_lng - (p_radius_km / (111.045 * GREATEST(ABS(COS(RADIANS(p_lat))), 0.01)))
                         AND p_lng + (p_radius_km / (111.045 * GREATEST(ABS(COS(RADIANS(p_lat))), 0.01)))
    AND 6371.0 * 2.0 * ASIN(SQRT(
      POWER(SIN(RADIANS(pl.latitude - p_lat) / 2.0), 2)
      + COS(RADIANS(p_lat)) * COS(RADIANS(pl.latitude))
      * POWER(SIN(RADIANS(pl.longitude - p_lng) / 2.0), 2)
    )) <= p_radius_km
  ORDER BY 6371.0 * 2.0 * ASIN(SQRT(
    POWER(SIN(RADIANS(pl.latitude - p_lat) / 2.0), 2)
    + COS(RADIANS(p_lat)) * COS(RADIANS(pl.latitude))
    * POWER(SIN(RADIANS(pl.longitude - p_lng) / 2.0), 2)
  ))
  LIMIT LEAST(GREATEST(p_limit, 1), 100);
$$;

GRANT EXECUTE ON FUNCTION public.fetch_nearby_public_listings(double precision, double precision, double precision, public.account_type, text, text, integer)
  TO anon, authenticated;
***
