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
-- Ancienne vue public_profiles supprimee : voir 20261227120000_public_profile_and_listing_country_hardening.sql (projection RLS).

GRANT SELECT ON public.public_profiles TO anon, authenticated;
