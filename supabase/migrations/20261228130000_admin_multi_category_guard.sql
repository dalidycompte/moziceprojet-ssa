-- Only the administrator account may publish listings in a category different
-- from the professional account/business category.
CREATE OR REPLACE FUNCTION public.enforce_listing_category_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  actor uuid;
  account_category public.account_type;
  business_category public.account_type;
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  actor := auth.uid();
  IF actor IS NULL THEN
    RAISE EXCEPTION 'Authenticated owner or administrator required for listing writes'
      USING ERRCODE = '42501';
  END IF;

  IF public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.owner_id IS DISTINCT FROM actor THEN
    RAISE EXCEPTION 'Listing owner must match the authenticated user'
      USING ERRCODE = '42501';
  END IF;

  SELECT p.account_type INTO account_category
  FROM public.profiles AS p
  WHERE p.id = actor;

  SELECT b.account_type INTO business_category
  FROM public.businesses AS b
  WHERE b.id = NEW.business_id AND b.owner_id = actor;

  IF account_category IS NULL OR business_category IS NULL THEN
    RAISE EXCEPTION 'A professional account category is required'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.category IS DISTINCT FROM account_category
     OR NEW.category IS DISTINCT FROM business_category THEN
    RAISE EXCEPTION 'Only the administrator account may publish multiple categories'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_listing_category_integrity() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS enforce_listing_category_integrity ON public.listings;
CREATE TRIGGER enforce_listing_category_integrity
BEFORE INSERT OR UPDATE ON public.listings
FOR EACH ROW EXECUTE FUNCTION public.enforce_listing_category_integrity();
