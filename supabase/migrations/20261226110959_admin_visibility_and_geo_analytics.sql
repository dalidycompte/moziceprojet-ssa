-- La souscription la plus récemment modifiée est la souscription de référence.
-- En mode gratuit, l'absence de souscription reste permise, mais une souscription
-- de référence expirée/suspendue (ou arrivée à échéance) masque l'établissement.
CREATE INDEX IF NOT EXISTS subscriptions_current_idx
  ON public.subscriptions (business_id, updated_at DESC, created_at DESC, id DESC);

CREATE OR REPLACE FUNCTION public.business_is_visible(bid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH current_subscription AS (
    SELECT sub.status, sub.expires_at
    FROM public.subscriptions sub
    WHERE sub.business_id = bid
    ORDER BY sub.updated_at DESC, sub.created_at DESC, sub.id DESC
    LIMIT 1
  )
  SELECT (
    EXISTS (
      SELECT 1 FROM current_subscription
      WHERE status IN ('trial', 'active') AND expires_at > now()
    )
    OR (
      COALESCE((
        SELECT s.value #>> '{}' = 'free'
        FROM public.platform_settings s
        WHERE s.key = 'platform_mode'
      ), false)
      AND NOT EXISTS (
        SELECT 1 FROM current_subscription
        WHERE status IN ('expired', 'suspended')
           OR (status IN ('trial', 'active') AND expires_at <= now())
      )
    )
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = (SELECT b.owner_id FROM public.businesses b WHERE b.id = bid)
      AND (p.is_suspended OR p.banned_at IS NOT NULL)
  );
$$;

-- Les identifiants visiteurs/utilisateurs restent côté serveur : le panneau admin
-- reçoit uniquement les agrégats par pays et par jour.
CREATE OR REPLACE FUNCTION public.admin_visitor_country_stats(
  p_start_date date,
  p_end_date date
)
RETURNS TABLE (
  country_code text,
  event_date date,
  visits bigint,
  registered bigint,
  anonymous bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Accès administrateur requis.';
  END IF;
  IF p_start_date IS NULL OR p_end_date IS NULL OR p_start_date > p_end_date THEN
    RAISE EXCEPTION 'Période invalide.';
  END IF;
  IF p_end_date - p_start_date > 364 THEN
    RAISE EXCEPTION 'La période maximale est de 365 jours.';
  END IF;

  RETURN QUERY
  SELECT
    e.country_code,
    e.event_date,
    count(*)::bigint AS visits,
    count(*) FILTER (WHERE e.user_id IS NOT NULL)::bigint AS registered,
    count(*) FILTER (WHERE e.user_id IS NULL)::bigint AS anonymous
  FROM public.visitor_country_events e
  WHERE e.event_date BETWEEN p_start_date AND p_end_date
  GROUP BY e.country_code, e.event_date
  ORDER BY e.event_date DESC, count(*) DESC, e.country_code;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_visitor_country_stats(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_visitor_country_stats(date, date) TO authenticated;

-- Les appels publics de suivi/contact doivent respecter la même visibilité RLS.
CREATE OR REPLACE FUNCTION public.track_listing_event(
  p_listing_id uuid,
  p_event_type public.listing_event_type
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  bid uuid;
  vid uuid;
BEGIN
  IF NOT public.listing_is_public(p_listing_id) THEN
    RETURN;
  END IF;

  vid := CASE WHEN auth.role() = 'authenticated' THEN auth.uid() ELSE NULL END;
  SELECT business_id INTO bid FROM public.listings WHERE id = p_listing_id;
  IF bid IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.listing_events (listing_id, business_id, event_type, viewer_id)
  VALUES (p_listing_id, bid, p_event_type, vid);

  IF p_event_type = 'listing_view' THEN
    UPDATE public.listings SET views_count = views_count + 1 WHERE id = p_listing_id;
  ELSIF p_event_type = 'phone_click' THEN
    UPDATE public.listings SET phone_clicks = phone_clicks + 1 WHERE id = p_listing_id;
  ELSIF p_event_type = 'whatsapp_click' THEN
    UPDATE public.listings SET whatsapp_clicks = whatsapp_clicks + 1 WHERE id = p_listing_id;
  END IF;
END;
$$;
GRANT EXECUTE ON FUNCTION public.track_listing_event(uuid, public.listing_event_type) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.send_anonymous_message(
  p_listing_id uuid,
  p_name text,
  p_email text,
  p_phone text,
  p_body text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_listing record;
  v_conv_id uuid;
  v_recent integer;
  v_email text := nullif(btrim(coalesce(p_email, '')), '');
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_name text := btrim(coalesce(p_name, ''));
  v_body text := btrim(coalesce(p_body, ''));
BEGIN
  IF char_length(v_name) < 2 OR char_length(v_name) > 80 THEN
    RAISE EXCEPTION 'Veuillez indiquer votre nom (2 a 80 caracteres).';
  END IF;
  IF char_length(v_body) < 5 OR char_length(v_body) > 2000 THEN
    RAISE EXCEPTION 'Votre message doit contenir entre 5 et 2000 caracteres.';
  END IF;
  IF v_email IS NULL AND v_phone IS NULL THEN
    RAISE EXCEPTION 'Indiquez un e-mail ou un telephone pour recevoir la reponse.';
  END IF;
  IF v_email IS NOT NULL AND v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'Adresse e-mail invalide.';
  END IF;

  SELECT l.id, l.business_id, l.owner_id, l.status
    INTO v_listing
    FROM public.listings l
   WHERE l.id = p_listing_id;

  IF v_listing.id IS NULL OR v_listing.status <> 'published' OR NOT public.listing_is_public(p_listing_id) THEN
    RAISE EXCEPTION 'Cette annonce n''est pas disponible.';
  END IF;

  SELECT count(*) INTO v_recent
    FROM public.conversations c
   WHERE c.listing_id = p_listing_id
     AND c.client_id IS NULL
     AND coalesce(c.client_email, '') = coalesce(v_email, '')
     AND c.created_at > now() - interval '1 hour';
  IF v_recent >= 3 THEN
    RAISE EXCEPTION 'Trop de messages envoyes. Merci de reessayer plus tard.';
  END IF;

  SELECT c.id INTO v_conv_id
    FROM public.conversations c
   WHERE c.listing_id = p_listing_id
     AND c.client_id IS NULL
     AND coalesce(c.client_email, '') = coalesce(v_email, '')
     AND coalesce(c.client_phone, '') = coalesce(v_phone, '')
   ORDER BY c.created_at DESC
   LIMIT 1;

  IF v_conv_id IS NULL THEN
    INSERT INTO public.conversations (listing_id, business_id, owner_id, client_id, client_name, client_email, client_phone)
    VALUES (p_listing_id, v_listing.business_id, v_listing.owner_id, NULL, v_name, v_email, v_phone)
    RETURNING id INTO v_conv_id;
  END IF;

  INSERT INTO public.messages (conversation_id, sender_id, sender_role, body)
  VALUES (v_conv_id, NULL, 'client', v_body);
  UPDATE public.conversations SET last_message_at = now() WHERE id = v_conv_id;
  RETURN v_conv_id;
END;
$$;
REVOKE ALL ON FUNCTION public.send_anonymous_message(uuid, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.send_anonymous_message(uuid, text, text, text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.toggle_video_like(p_video_id uuid, p_visitor_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
    WHERE v.id = p_video_id AND v.is_active AND public.listing_is_public(v.listing_id)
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
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
    WHERE v.id = p_video_id AND v.is_active AND public.listing_is_public(v.listing_id)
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

CREATE OR REPLACE FUNCTION public.list_video_comments(p_video_id uuid)
RETURNS TABLE (id uuid, author_name text, content text, created_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.id, c.author_name, c.content, c.created_at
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

CREATE OR REPLACE FUNCTION public.track_video_share(p_video_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.videos v
  SET share_count = share_count + 1, updated_at = now()
  WHERE v.id = p_video_id
    AND v.is_active
    AND public.listing_is_public(v.listing_id)
  RETURNING v.share_count INTO v_count;
  RETURN coalesce(v_count, 0);
END;
$$;

GRANT EXECUTE ON FUNCTION public.toggle_video_like(uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_video_comment(uuid, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_video_comments(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.track_video_share(uuid) TO anon, authenticated;
