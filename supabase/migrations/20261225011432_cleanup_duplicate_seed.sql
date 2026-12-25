-- ============================================================
-- Nettoyage des doublons issus du double jeu de démonstration
-- ============================================================

WITH ranked AS (
  SELECT id, row_number() OVER (PARTITION BY title ORDER BY created_at, id) AS rn
  FROM public.listings
)
DELETE FROM public.listings WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

WITH ranked AS (
  SELECT id, row_number() OVER (PARTITION BY listing_id, author_name ORDER BY created_at, id) AS rn
  FROM public.reviews
)
DELETE FROM public.reviews WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

UPDATE public.listings l SET
  rating_avg = COALESCE((SELECT ROUND(AVG(r.rating)::numeric, 2) FROM public.reviews r WHERE r.listing_id = l.id AND r.is_approved), 0),
  reviews_count = (SELECT COUNT(*) FROM public.reviews r WHERE r.listing_id = l.id AND r.is_approved);
