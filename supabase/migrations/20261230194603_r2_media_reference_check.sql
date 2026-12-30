-- Vérification centralisée des références avant suppression d'un objet R2.
-- Cette fonction ne modifie aucune donnée et ne peut être appelée que par
-- un utilisateur authentifié propriétaire du chemin ou un administrateur.
CREATE OR REPLACE FUNCTION public.is_mozice_media_referenced(p_url text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_owner text;
BEGIN
  IF auth.uid() IS NULL OR p_url IS NULL OR length(p_url) > 2048 THEN
    RAISE EXCEPTION 'Unauthorized media reference check' USING ERRCODE = '42501';
  END IF;

  v_owner := split_part(split_part(p_url, '/owners/', 2), '/', 1);
  IF v_owner = '' OR (v_owner <> auth.uid()::text AND NOT public.is_admin()) THEN
    RAISE EXCEPTION 'Media owner mismatch' USING ERRCODE = '42501';
  END IF;

  RETURN
    EXISTS (SELECT 1 FROM public.profiles WHERE avatar_url = p_url)
    OR EXISTS (SELECT 1 FROM public.businesses WHERE logo_url = p_url OR banner_url = p_url)
    OR EXISTS (SELECT 1 FROM public.listing_images WHERE url = p_url)
    OR EXISTS (SELECT 1 FROM public.listings WHERE video_url = p_url)
    OR EXISTS (SELECT 1 FROM public.messages WHERE image_url = p_url)
    OR EXISTS (SELECT 1 FROM public.restaurant_dishes WHERE image_url = p_url)
    OR EXISTS (SELECT 1 FROM public.videos WHERE video_url = p_url OR thumbnail_url = p_url)
    OR EXISTS (
      SELECT 1
      FROM public.platform_settings AS setting
      WHERE EXISTS (
        WITH RECURSIVE json_nodes(node) AS (
          SELECT setting.value
          UNION ALL
          SELECT child.node
          FROM json_nodes AS parent
          CROSS JOIN LATERAL (
            SELECT element AS node
            FROM jsonb_array_elements(
              CASE WHEN jsonb_typeof(parent.node) = 'array' THEN parent.node ELSE '[]'::jsonb END
            ) AS array_value(element)
            UNION ALL
            SELECT object_value AS node
            FROM jsonb_each(
              CASE WHEN jsonb_typeof(parent.node) = 'object' THEN parent.node ELSE '{}'::jsonb END
            ) AS object_entry(key, object_value)
          ) AS child
        )
        SELECT 1 FROM json_nodes WHERE node = to_jsonb(p_url)
      )
    );
END;
$$;

REVOKE ALL ON FUNCTION public.is_mozice_media_referenced(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_mozice_media_referenced(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_mozice_media_referenced(text) TO authenticated;
