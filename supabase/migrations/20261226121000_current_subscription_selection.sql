-- Le dernier abonnement créé reste l'abonnement de référence même si un ancien
-- abonnement est modifié lors d'un rafraîchissement de statut.
DROP INDEX IF EXISTS public.subscriptions_current_idx;
CREATE INDEX subscriptions_current_idx
  ON public.subscriptions (business_id, created_at DESC, id DESC);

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
    ORDER BY sub.created_at DESC, sub.id DESC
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
