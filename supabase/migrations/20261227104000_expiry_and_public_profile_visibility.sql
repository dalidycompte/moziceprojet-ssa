-- Keep expiry states consistent for both trials and paid subscriptions.
-- Public listing visibility is still checked synchronously against expires_at.
CREATE OR REPLACE FUNCTION public.refresh_subscription_statuses() RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated integer;
BEGIN
  UPDATE public.subscriptions
  SET status = 'expired', updated_at = statement_timestamp()
  WHERE status IN ('trial', 'active')
    AND expires_at <= statement_timestamp();
  GET DIAGNOSTICS updated = ROW_COUNT;
  RETURN updated;
END;
$$;

-- This maintenance RPC must not be callable by unauthenticated visitors.
REVOKE EXECUTE ON FUNCTION public.refresh_subscription_statuses() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.refresh_subscription_statuses() TO authenticated;

-- A profile's small public projection is exposed only when there is a public
-- business profile or an approved review on a currently public listing.
-- The SECURITY DEFINER view is intentionally retained for public joins, but
-- filtered here so it cannot enumerate unrelated/expired/suspended accounts.
CREATE OR REPLACE VIEW public.public_profiles
WITH (security_barrier = true)
AS
SELECT p.id, p.username, p.first_name, p.last_name, p.avatar_url, p.city
FROM public.profiles AS p
WHERE EXISTS (
  SELECT 1
  FROM public.businesses AS b
  WHERE b.owner_id = p.id
    AND public.business_is_visible(b.id)
)
OR EXISTS (
  SELECT 1
  FROM public.reviews AS r
  WHERE r.author_id = p.id
    AND r.is_approved
    AND public.listing_is_public(r.listing_id)
);

GRANT SELECT ON public.public_profiles TO anon, authenticated;
