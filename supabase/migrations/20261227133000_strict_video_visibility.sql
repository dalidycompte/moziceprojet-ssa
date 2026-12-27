-- Visibilité stricte des vidéos du fil public.
--
-- Règle métier : une vidéo n'est visible publiquement que si son annonce
-- est publiée ET que l'abonnement du vendeur est actif (essai ou payant,
-- non expiré). Dès que l'annonce est suspendue ou que l'abonnement expire,
-- la vidéo disparaît de toutes les pages, catégories et recherches, puis
-- réapparaît automatiquement après réactivation/renouvellement.
--
-- Les fonctions listing_is_public / business_is_visible appliquent déjà
-- cette règle de façon synchrone. Cette migration :
--   1. retire le contournement « le propriétaire lit toujours ses vidéos »
--      pour les lectures publiques (le propriétaire connecté voyait ses
--      propres vidéos masquées dans le fil) ;
--   2. fait porter à is_active la même règle (published + abonnement actif)
--      pour que l'état stocké reflète la visibilité réelle ;
--   3. re-synchronise les lignes existantes.
-- L'accès en écriture du propriétaire et des admins est inchangé : il peut
-- toujours gérer (modifier/supprimer) sa vidéo depuis son espace pro.

-- 1. Lecture publique : uniquement les vidéos d'annonces publiques.
DROP POLICY IF EXISTS "Public reads active videos" ON public.videos;
DROP POLICY IF EXISTS "Owners read own videos" ON public.videos;

CREATE POLICY "Public reads active videos" ON public.videos
  FOR SELECT TO anon, authenticated
  USING (is_active AND public.listing_is_public(listing_id));

-- Les admins gardent une lecture complète pour la modération.
CREATE POLICY "Admins read all videos" ON public.videos
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- 2. Synchronisation annonce -> vidéo : is_active reflète la visibilité réelle.
CREATE OR REPLACE FUNCTION public.sync_listing_video() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE thumb text;
BEGIN
  IF NEW.video_url IS NULL OR btrim(NEW.video_url) = '' THEN
    DELETE FROM public.videos WHERE listing_id = NEW.id;
    RETURN NEW;
  END IF;

  SELECT url INTO thumb FROM public.listing_images
  WHERE listing_id = NEW.id
  ORDER BY sort_order ASC
  LIMIT 1;

  INSERT INTO public.videos (listing_id, business_id, owner_id, video_url, thumbnail_url, caption, is_active)
  VALUES (
    NEW.id, NEW.business_id, NEW.owner_id, btrim(NEW.video_url), thumb, NEW.title,
    NEW.status = 'published' AND public.business_is_visible(NEW.business_id)
  )
  ON CONFLICT (listing_id) DO UPDATE
    SET video_url = EXCLUDED.video_url,
        thumbnail_url = COALESCE(EXCLUDED.thumbnail_url, public.videos.thumbnail_url),
        caption = EXCLUDED.caption,
        is_active = EXCLUDED.is_active,
        updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS listings_sync_video ON public.listings;
CREATE TRIGGER listings_sync_video
  AFTER INSERT OR UPDATE OF video_url, status, title ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.sync_listing_video();

-- 3. Resynchronisation des vidéos existantes.
UPDATE public.videos v
SET is_active = public.listing_is_public(v.listing_id),
    updated_at = now()
FROM public.listings l
WHERE l.id = v.listing_id;
