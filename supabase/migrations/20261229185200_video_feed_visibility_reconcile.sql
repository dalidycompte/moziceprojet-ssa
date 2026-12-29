-- Réconcilie l'accès au fil vidéo avec la visibilité actuelle de l'annonce.
-- `videos.is_active` est une valeur dénormalisée synchronisée par trigger;
-- elle peut rester false après un changement d'abonnement effectué sur
-- `subscriptions` ou `businesses`, sans modification de l'annonce.
-- Les données vidéo ne sont ni modifiées ni supprimées.

DROP POLICY IF EXISTS "Public reads active videos" ON public.videos;
CREATE POLICY "Public reads active videos" ON public.videos
  FOR SELECT TO anon, authenticated
  USING (public.listing_is_public(listing_id));

CREATE OR REPLACE FUNCTION public.toggle_video_like(p_video_id uuid, p_visitor_id text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_visitor text := left(btrim(coalesce(p_visitor_id, '')), 64);
  v_exists boolean;
  v_recent integer;
  v_count integer;
BEGIN
  IF v_visitor = '' THEN
    RAISE EXCEPTION 'Identifiant visiteur requis';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.videos v
    WHERE v.id = p_video_id AND public.listing_is_public(v.listing_id)
  ) THEN
    RAISE EXCEPTION 'Vidéo indisponible';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.video_likes WHERE video_id = p_video_id AND visitor_id = v_visitor
  ) INTO v_exists;

  IF v_exists THEN
    DELETE FROM public.video_likes WHERE video_id = p_video_id AND visitor_id = v_visitor;
  ELSE
    SELECT count(*) INTO v_recent FROM public.video_likes
    WHERE visitor_id = v_visitor AND created_at > now() - interval '1 hour';
    IF v_recent >= 60 THEN
      RAISE EXCEPTION 'Trop de mentions J''aime envoyées. Réessayez plus tard.';
    END IF;
    INSERT INTO public.video_likes (video_id, visitor_id)
    VALUES (p_video_id, v_visitor)
    ON CONFLICT DO NOTHING;
  END IF;

  SELECT count(*) INTO v_count FROM public.video_likes WHERE video_id = p_video_id;
  UPDATE public.videos SET like_count = v_count, updated_at = now() WHERE id = p_video_id;

  RETURN jsonb_build_object('liked', NOT v_exists, 'like_count', v_count);
END;
$$;

CREATE OR REPLACE FUNCTION public.add_video_comment(
  p_video_id uuid,
  p_visitor_id text,
  p_author_name text,
  p_content text
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_visitor text := left(btrim(coalesce(p_visitor_id, '')), 64);
  v_name text := left(btrim(coalesce(p_author_name, '')), 40);
  v_content text := left(btrim(coalesce(p_content, '')), 500);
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

  INSERT INTO public.video_comments (video_id, visitor_id, author_name, content)
  VALUES (p_video_id, v_visitor, v_name, v_content)
  RETURNING id INTO v_id;

  SELECT count(*) INTO v_count FROM public.video_comments
  WHERE video_id = p_video_id AND is_visible;
  UPDATE public.videos SET comment_count = v_count, updated_at = now() WHERE id = p_video_id;

  RETURN jsonb_build_object(
    'id', v_id,
    'author_name', v_name,
    'content', v_content,
    'created_at', now(),
    'comment_count', v_count
  );
END;
$$;
