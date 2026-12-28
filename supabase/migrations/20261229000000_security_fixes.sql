-- Correctifs d'audit (ne supprime aucune donnée).

-- 1. APK : plus aucune écriture avec la clé publique (le CI utilise service_role).
drop policy if exists "CI update app download settings" on public.platform_settings;
drop policy if exists "CI upload latest apk" on storage.objects;
drop policy if exists "CI update latest apk" on storage.objects;

-- 2. Statistiques : écriture uniquement via track_listing_event.
drop policy if exists "Anyone records events" on public.listing_events;

-- 3. La garde de catégorie ne doit pas bloquer les compteurs (vues, clics, avis).
create or replace function public.enforce_listing_category_integrity()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
declare account_category public.account_type; business_category public.account_type;
begin
  if tg_op = 'UPDATE' and new.category is not distinct from old.category
     and new.owner_id is not distinct from old.owner_id
     and new.business_id is not distinct from old.business_id then
    return new; -- la propriété reste contrôlée par RLS et la garde pays
  end if;
  if auth.role() = 'service_role' or public.is_admin() then return new; end if;
  if auth.uid() is null or new.owner_id is distinct from auth.uid() then
    raise exception 'Listing owner must match the authenticated user' using errcode = '42501';
  end if;
  select p.account_type into account_category from public.profiles p where p.id = auth.uid();
  select b.account_type into business_category from public.businesses b
    where b.id = new.business_id and b.owner_id = auth.uid();
  if account_category is null or business_category is null then
    raise exception 'A professional account category is required' using errcode = '23514';
  end if;
  if new.category is distinct from account_category or new.category is distinct from business_category then
    raise exception 'Only the administrator account may publish multiple categories' using errcode = '42501';
  end if;
  return new;
end $$;

-- 4. Champs réservés à l'administration.
create or replace function public.protect_listing_fields()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if auth.role() = 'service_role' or public.is_admin()
     or coalesce(current_setting('app.mozice_system_write', true), '') = 'rating_sync' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.is_sponsored := false; new.is_verified := false; new.rejection_reason := null;
    new.views_count := 0; new.phone_clicks := 0; new.whatsapp_clicks := 0;
    new.rating_avg := 0; new.reviews_count := 0;
  else
    new.is_sponsored := old.is_sponsored; new.is_verified := old.is_verified;
    new.rejection_reason := old.rejection_reason;
    new.views_count := old.views_count; new.phone_clicks := old.phone_clicks;
    new.whatsapp_clicks := old.whatsapp_clicks;
    new.rating_avg := old.rating_avg; new.reviews_count := old.reviews_count;
    if (old.status = 'rejected' and new.status not in ('rejected', 'pending', 'draft'))
       or (old.rejection_reason is not null and new.status = 'published' and old.status <> 'published') then
      raise exception 'Cette annonce doit être validée par un administrateur.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists protect_listing_fields on public.listings;
create trigger protect_listing_fields before insert or update on public.listings
  for each row execute function public.protect_listing_fields();

create or replace function public.protect_business_verified()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if auth.role() = 'service_role' or public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then new.is_verified := false; else new.is_verified := old.is_verified; end if;
  return new;
end $$;
drop trigger if exists protect_business_verified on public.businesses;
create trigger protect_business_verified before insert or update on public.businesses
  for each row execute function public.protect_business_verified();

-- 5. Photos, plats et vidéos : seulement sur ses propres annonces.
create or replace function public.owns_listing(lid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.listings where id = lid and owner_id = auth.uid()) or public.is_admin();
$$;
do $$
declare t text;
begin
  foreach t in array array['listing_images','restaurant_dishes','videos'] loop
    execute format('drop policy if exists "Own listing only insert" on public.%I', t);
    execute format('create policy "Own listing only insert" on public.%I as restrictive for insert to authenticated with check (public.owns_listing(listing_id))', t);
    execute format('drop policy if exists "Own listing only update" on public.%I', t);
    execute format('create policy "Own listing only update" on public.%I as restrictive for update to authenticated using (true) with check (public.owns_listing(listing_id))', t);
  end loop;
end $$;

-- 6. Un seul essai gratuit par compte, même après suppression de l'établissement.
create table if not exists public.trial_claims (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  claimed_at timestamptz not null default now()
);
alter table public.trial_claims enable row level security;
insert into public.trial_claims(owner_id) select distinct owner_id from public.subscriptions on conflict do nothing;
create or replace function public.limit_trial() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'trial' and not public.is_admin() and coalesce(auth.role(), '') <> 'service_role' then
    insert into public.trial_claims(owner_id) values (new.owner_id) on conflict do nothing;
    if not found and coalesce((select value #>> '{}' from public.platform_settings where key = 'platform_mode'), 'paid') <> 'free' then
      new.status := 'expired'; new.expires_at := now();
    end if;
  end if;
  return new;
end $$;
drop trigger if exists limit_trial on public.subscriptions;
create trigger limit_trial before insert on public.subscriptions
  for each row execute function public.limit_trial();

-- 7. Avis : un par compte et par annonce ; la modération reste à l'administrateur.
create or replace function public.protect_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.role() = 'service_role' or public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    if new.author_id is not null and exists (select 1 from public.reviews
         where listing_id = new.listing_id and author_id = new.author_id) then
      raise exception 'Vous avez déjà noté cette annonce.';
    end if;
    new.is_approved := coalesce((select value #>> '{}' from public.platform_settings
                                  where key = 'reviews_auto_publish'), 'true') = 'true';
  else
    new.is_approved := old.is_approved; new.listing_id := old.listing_id;
  end if;
  return new;
end $$;
drop trigger if exists protect_review on public.reviews;
create trigger protect_review before insert or update on public.reviews
  for each row execute function public.protect_review();

-- 8. Liens cartographiques : http(s) uniquement (n'invalide pas les lignes existantes).
alter table public.businesses drop constraint if exists businesses_maps_url_http;
alter table public.businesses add constraint businesses_maps_url_http
  check (maps_url is null or maps_url = '' or maps_url ~* '^https?://') not valid;
