-- Compteurs des tableaux de bord : chaque clic d'un visiteur sur une
-- annonce est enregistré une seule fois, daté côté serveur, et diffusé
-- en temps réel aux dashboards administrateur et professionnel.
--
-- 1) Déduplication serveur : un même visiteur connecté (viewer_id) ne
--    peut pas comptabiliser deux fois le même type d'événement sur la
--    même annonce dans une fenêtre de 30 secondes (double clic,
--    rechargement de page, double appel). Les visiteurs anonymes ne
--    portent pas d'identifiant : la déduplication côté client
--    (sessionStorage) couvre ce cas, et le serveur reste la référence.
-- 2) Les compteurs listings (views_count, phone_clicks, whatsapp_clicks)
--    sont incrémentés dans la même transaction que l'événement, avec
--    le contexte système interne déjà utilisé pour les avis, afin de
--    contourner la garde d'intégrité des annonces sans l'affaiblir :
--    la garde n'autorise ce passage que si seuls ces compteurs changent.

CREATE OR REPLACE FUNCTION public.track_listing_event(p_listing_id uuid, p_event_type listing_event_type)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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

  -- Anti-double comptage : même visiteur connecté, même annonce, même
  -- type d'événement dans les 30 dernières secondes -> ignoré.
  IF vid IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.listing_events e
    WHERE e.listing_id = p_listing_id
      AND e.event_type = p_event_type
      AND e.viewer_id = vid
      AND e.created_at > now() - interval '30 seconds'
  ) THEN
    RETURN;
  END IF;

  INSERT INTO public.listing_events (listing_id, business_id, event_type, viewer_id)
  VALUES (p_listing_id, bid, p_event_type, vid);

  PERFORM set_config('app.mozice_system_write', 'rating_sync', true);
  IF p_event_type = 'listing_view' THEN
    UPDATE public.listings SET views_count = COALESCE(views_count, 0) + 1 WHERE id = p_listing_id;
  ELSIF p_event_type = 'phone_click' THEN
    UPDATE public.listings SET phone_clicks = COALESCE(phone_clicks, 0) + 1 WHERE id = p_listing_id;
  ELSIF p_event_type = 'whatsapp_click' THEN
    UPDATE public.listings SET whatsapp_clicks = COALESCE(whatsapp_clicks, 0) + 1 WHERE id = p_listing_id;
  END IF;
  PERFORM set_config('app.mozice_system_write', '', true);
END;
$function$;

-- La garde enforce_listing_country_integrity autorise le contexte
-- système uniquement lorsque les champs métier sensibles restent
-- inchangés ; seuls les compteurs internes (rating_avg,
-- reviews_count, views_count, phone_clicks, whatsapp_clicks) peuvent
-- évoluer pendant ce passage. Toute écriture directe d'un client sur
-- une annonce reste rejetée comme avant.
