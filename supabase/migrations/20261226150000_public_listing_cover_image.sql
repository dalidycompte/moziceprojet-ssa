-- Corrige l'image de couverture du fil public après réactivation d'une annonce.
-- La vue reste security_invoker pour respecter les RLS, mais la sous-requête
-- d'image doit lire de manière contrôlée les lignes publiques.
CREATE OR REPLACE FUNCTION public.public_listing_cover_image(lid uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT li.url
  FROM public.listing_images li
  WHERE li.listing_id = lid
    AND public.listing_is_public(lid)
  ORDER BY li.sort_order, li.created_at
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.public_listing_cover_image(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_listing_cover_image(uuid) TO anon, authenticated;

CREATE OR REPLACE VIEW public.public_listings
WITH (security_invoker = true)
AS
SELECT
  l.*,
  b.name AS business_name,
  public.public_listing_cover_image(l.id) AS image_url
FROM public.listings l
JOIN public.businesses b ON b.id = l.business_id
WHERE public.listing_is_public(l.id);

GRANT SELECT ON public.public_listings TO anon, authenticated;
