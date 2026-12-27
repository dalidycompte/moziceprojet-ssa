-- Replace the owner-context public profile view with a safe projection table
-- whose rows are governed by RLS. The projection contains no email, phone,
-- credential hashes, moderation fields, or account secrets.
CREATE TABLE IF NOT EXISTS public.public_profile_projection (
  id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  username text,
  first_name text,
  last_name text,
  avatar_url text,
  city text
);

ALTER TABLE public.public_profile_projection ENABLE ROW LEVEL SECURITY;

INSERT INTO public.public_profile_projection (id, username, first_name, last_name, avatar_url, city)
SELECT id, username, first_name, last_name, avatar_url, city
FROM public.profiles
ON CONFLICT (id) DO UPDATE SET
  username = EXCLUDED.username,
  first_name = EXCLUDED.first_name,
  last_name = EXCLUDED.last_name,
  avatar_url = EXCLUDED.avatar_url,
  city = EXCLUDED.city;

CREATE OR REPLACE FUNCTION public.sync_public_profile_projection()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  INSERT INTO public.public_profile_projection (id, username, first_name, last_name, avatar_url, city)
  VALUES (NEW.id, NEW.username, NEW.first_name, NEW.last_name, NEW.avatar_url, NEW.city)
  ON CONFLICT (id) DO UPDATE SET
    username = EXCLUDED.username,
    first_name = EXCLUDED.first_name,
    last_name = EXCLUDED.last_name,
    avatar_url = EXCLUDED.avatar_url,
    city = EXCLUDED.city;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.sync_public_profile_projection() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS sync_public_profile_projection ON public.profiles;
CREATE TRIGGER sync_public_profile_projection
AFTER INSERT OR UPDATE OF username, first_name, last_name, avatar_url, city
ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.sync_public_profile_projection();

DROP POLICY IF EXISTS "Public reads eligible profile projections" ON public.public_profile_projection;
CREATE POLICY "Public reads eligible profile projections"
ON public.public_profile_projection
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.businesses AS b
    WHERE b.owner_id = public_profile_projection.id
      AND public.business_is_visible(b.id)
  )
  OR EXISTS (
    SELECT 1
    FROM public.reviews AS r
    WHERE r.author_id = public_profile_projection.id
      AND r.is_approved
      AND public.listing_is_public(r.listing_id)
  )
);
GRANT SELECT ON public.public_profile_projection TO anon, authenticated;

CREATE OR REPLACE VIEW public.public_profiles
WITH (security_barrier = true, security_invoker = true)
AS
SELECT p.id, p.username, p.first_name, p.last_name, p.avatar_url, p.city
FROM public.public_profile_projection AS p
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

-- Navigation country is a visitor preference, not seller-account data. Only
-- an administrator may change the stored seller country. When an administrator
-- corrects it, keep the business country in sync; existing listings retain
-- their publication country.
CREATE OR REPLACE FUNCTION public.enforce_profile_country_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.country_code IS DISTINCT FROM OLD.country_code THEN
    IF auth.role() <> 'service_role' AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Seller account country can only be changed by an administrator'
        USING ERRCODE = '42501';
    END IF;
    UPDATE public.businesses
    SET country_code = NEW.country_code
    WHERE owner_id = NEW.id AND country_code IS DISTINCT FROM NEW.country_code;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_profile_country_integrity() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS enforce_profile_country_integrity ON public.profiles;
CREATE TRIGGER enforce_profile_country_integrity
BEFORE UPDATE OF country_code ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_country_integrity();

CREATE OR REPLACE FUNCTION public.enforce_business_country_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  account_country text;
BEGIN
  IF auth.role() = 'service_role' OR public.is_admin() THEN
    RETURN NEW;
  END IF;
  IF auth.uid() IS NULL OR NEW.owner_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Business owner must match the authenticated user'
      USING ERRCODE = '42501';
  END IF;
  SELECT p.country_code INTO account_country
  FROM public.profiles AS p WHERE p.id = NEW.owner_id;
  IF TG_OP = 'INSERT' THEN
    IF account_country IS NULL OR NEW.country_code IS DISTINCT FROM account_country THEN
      RAISE EXCEPTION 'Business country must match the seller account country'
        USING ERRCODE = '23514';
    END IF;
  ELSE
    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
      RAISE EXCEPTION 'Business owner can only be changed by an administrator'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.country_code IS DISTINCT FROM OLD.country_code THEN
      RAISE EXCEPTION 'Business country can only be changed by an administrator'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_business_country_integrity() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS enforce_business_country_integrity ON public.businesses;
CREATE TRIGGER enforce_business_country_integrity
BEFORE INSERT OR UPDATE ON public.businesses
FOR EACH ROW EXECUTE FUNCTION public.enforce_business_country_integrity();

-- Enforce listing ownership and country integrity at the database boundary.
-- A regular owner sets the country at creation from the account country.
-- Existing listings keep their original country during ordinary edits.
-- Only an authenticated administrator or the service role can change it later.
CREATE OR REPLACE FUNCTION public.enforce_listing_country_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  actor uuid;
  account_country text;
  business_country text;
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

  IF NOT EXISTS (
    SELECT 1 FROM public.businesses AS b
    WHERE b.id = NEW.business_id AND b.owner_id = actor
  ) THEN
    RAISE EXCEPTION 'Listing business must belong to the authenticated user'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT p.country_code INTO account_country
    FROM public.profiles AS p
    WHERE p.id = actor;
    SELECT b.country_code INTO business_country
    FROM public.businesses AS b
    WHERE b.id = NEW.business_id AND b.owner_id = actor;
    IF account_country IS NULL
       OR NEW.country_code IS DISTINCT FROM account_country
       OR business_country IS DISTINCT FROM account_country THEN
      RAISE EXCEPTION 'New listing and business country must match the seller account country'
        USING ERRCODE = '23514';
    END IF;
  ELSE
    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id OR NEW.business_id IS DISTINCT FROM OLD.business_id THEN
      RAISE EXCEPTION 'Listing owner and business can only be changed by an administrator'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.country_code IS DISTINCT FROM OLD.country_code THEN
      RAISE EXCEPTION 'Listing country can only be changed by an administrator'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_listing_country_integrity() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS enforce_listing_country_integrity ON public.listings;
CREATE TRIGGER enforce_listing_country_integrity
BEFORE INSERT OR UPDATE ON public.listings
FOR EACH ROW EXECUTE FUNCTION public.enforce_listing_country_integrity();
