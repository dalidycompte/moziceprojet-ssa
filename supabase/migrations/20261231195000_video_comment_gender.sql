-- Genre de l'auteur d'un commentaire vidéo visiteur (avatar homme/femme).
--
-- Quand un visiteur commente une vidéo sans compte, il choisit « Femme » ou
-- « Homme ». Le choix est stocké sur le commentaire pour afficher ensuite
-- l'avatar correspondant (silhouette femme/homme) à côté du commentaire.
-- Les anciens commentaires gardent author_gender = NULL : l'interface
-- affiche alors l'initiale habituelle, sans rien casser.

ALTER TABLE public.video_comments
  ADD COLUMN IF NOT EXISTS author_gender text
    CHECK (author_gender IS NULL OR author_gender IN ('femme', 'homme'));

COMMENT ON COLUMN public.video_comments.author_gender IS
  'Genre choisi par le visiteur au moment du commentaire : femme ou homme (avatar associé).';

-- Nouvelle signature de add_video_comment avec le genre. L'ancienne
-- signature (4 paramètres) est supprimée pour éviter toute ambiguïté :
-- le frontend mis à jour appelle toujours la version à 5 paramètres.
DROP FUNCTION IF EXISTS public.add_video_comment(uuid, text, text, text);

CREATE OR REPLACE FUNCTION public.add_video_comment(
  p_video_id uuid,
  p_visitor_id text,
  p_author_name text,
  p_content text,
  p_author_gender text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_visitor text := left(btrim(coalesce(p_visitor_id, '')), 64);
  v_name text := left(btrim(coalesce(p_author_name, '')), 40);
  v_content text := left(btrim(coalesce(p_content, '')), 500);
  v_gender text := CASE
    WHEN lower(btrim(coalesce(p_author_gender, ''))) = 'femme' THEN 'femme'
    WHEN lower(btrim(coalesce(p_author_gender, ''))) = 'homme' THEN 'homme'
    ELSE NULL
  END;
  v_recent integer;
  v_id uuid;
  v_count integer;
BEGIN
  IF v_visitor = '' THEN
    RAISE EXCEPTION 'Identifiant visiteur requis';
  END IF;
  IF length(v_content) < 2 THEN
    RAISE EXCEPTION 'Votre commentaire est trop court.';
  END IF;
  IF v_name = '' THEN
    v_name := 'Visiteur';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.videos v
    WHERE v.id = p_video_id AND public.listing_is_public(v.listing_id)
  ) THEN
    RAISE EXCEPTION 'Vidéo indisponible';
  END IF;

  SELECT count(*) INTO v_recent FROM public.video_comments
  WHERE visitor_id = v_visitor AND created_at > now() - interval '10 minutes';
  IF v_recent >= 5 THEN
    RAISE EXCEPTION 'Trop de commentaires envoyés. Patientez quelques minutes.';
  END IF;

  INSERT INTO public.video_comments (video_id, visitor_id, author_name, content, author_gender)
  VALUES (p_video_id, v_visitor, v_name, v_content, v_gender)
  RETURNING id INTO v_id;

  SELECT count(*) INTO v_count FROM public.video_comments
  WHERE video_id = p_video_id AND is_visible;
  UPDATE public.videos SET comment_count = v_count, updated_at = now() WHERE id = p_video_id;

  RETURN jsonb_build_object(
    'id', v_id,
    'author_name', v_name,
    'content', v_content,
    'author_gender', v_gender,
    'created_at', now(),
    'comment_count', v_count
  );
END;
$$;

-- list_video_comments expose désormais aussi le genre, pour l'avatar.
-- La règle de visibilité existante est conservée à l'identique
-- (vidéo active + annonce publique), seul le genre est ajouté.
DROP FUNCTION IF EXISTS public.list_video_comments(uuid);

CREATE OR REPLACE FUNCTION public.list_video_comments(p_video_id uuid)
RETURNS TABLE (id uuid, author_name text, content text, created_at timestamptz, author_gender text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT c.id, c.author_name, c.content, c.created_at, c.author_gender
  FROM public.video_comments c
  WHERE c.video_id = p_video_id
    AND c.is_visible
    AND EXISTS (
      SELECT 1 FROM public.videos v
      WHERE v.id = p_video_id AND v.is_active AND public.listing_is_public(v.listing_id)
    )
  ORDER BY c.created_at DESC
  LIMIT 100;
$$;

REVOKE ALL ON FUNCTION public.add_video_comment(uuid, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_video_comment(uuid, text, text, text, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.list_video_comments(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_video_comments(uuid) TO anon, authenticated;
