-- Les requêtes de l'interface publique doivent rester filtrées même lorsqu'un
-- propriétaire ou un administrateur est connecté et bénéficie d'une lecture privée.
-- La vue impose donc listing_is_public avant toute exposition au client.
CREATE OR REPLACE VIEW public.public_listings
WITH (security_invoker = true)
AS
SELECT
  l.*,
  b.name AS business_name,
  (
    SELECT li.url
    FROM public.listing_images li
    WHERE li.listing_id = l.id
      AND public.listing_is_public(li.id)
    ORDER BY li.sort_order, li.created_at
    LIMIT 1
  ) AS image_url
FROM public.listings l
JOIN public.businesses b ON b.id = l.business_id
WHERE public.listing_is_public(l.id);

GRANT SELECT ON public.public_listings TO anon, authenticated;
