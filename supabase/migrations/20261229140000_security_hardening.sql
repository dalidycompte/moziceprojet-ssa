-- Durcissement de sécurité Mozice (non destructif : aucune donnée supprimée).
-- 1) Fonctions sensibles : seul le propriétaire ou un administrateur peut lire
--    son propre rôle/état de sanction ; les appels anonymes sont révoqués.
create or replace function public.get_user_role(uid uuid)
returns public.user_role
language sql stable security definer set search_path = pg_catalog, public as $$
  select case
    when auth.role() = 'service_role' or uid = auth.uid() or public.is_admin()
      then (select p.role from public.profiles p where p.id = uid)
    else null
  end;
$$;

create or replace function public.get_user_banned_at(uid uuid)
returns timestamp with time zone
language sql stable security definer set search_path = pg_catalog, public as $$
  select case
    when auth.role() = 'service_role' or uid = auth.uid() or public.is_admin()
      then (select p.banned_at from public.profiles p where p.id = uid)
    else null
  end;
$$;

create or replace function public.get_user_suspended(uid uuid)
returns boolean
language sql stable security definer set search_path = pg_catalog, public as $$
  select case
    when auth.role() = 'service_role' or uid = auth.uid() or public.is_admin()
      then coalesce((select p.is_suspended from public.profiles p where p.id = uid), false)
    else false
  end;
$$;

revoke all on function public.get_user_role(uuid) from public, anon;
revoke all on function public.get_user_banned_at(uuid) from public, anon;
revoke all on function public.get_user_suspended(uuid) from public, anon;
grant execute on function public.get_user_role(uuid) to authenticated, service_role;
grant execute on function public.get_user_banned_at(uuid) to authenticated, service_role;
grant execute on function public.get_user_suspended(uuid) to authenticated, service_role;

-- 2) Rafraîchissement des abonnements : réservé aux administrateurs/service_role.
create or replace function public.refresh_subscription_statuses()
returns integer
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  updated integer;
begin
  if auth.role() <> 'service_role' and not public.is_admin() then
    raise exception 'refresh_subscription_statuses requires an administrator' using errcode = '42501';
  end if;
  update public.subscriptions
     set status = 'expired', updated_at = statement_timestamp()
   where status in ('trial', 'active')
     and expires_at <= statement_timestamp();
  get diagnostics updated = row_count;
  return updated;
end;
$$;
revoke all on function public.refresh_subscription_statuses() from public, anon;
grant execute on function public.refresh_subscription_statuses() to authenticated, service_role;

-- 3) search_path fixe pour le trigger générique d'horodatage.
alter function public.set_updated_at() set search_path = pg_catalog, public;

-- 4) Les fonctions de trigger ne sont jamais appelées directement via l'API :
--    PostgreSQL les exécute avec les droits du propriétaire. On retire donc
--    EXECUTE de PUBLIC/anon/authenticated (le déclenchement reste fonctionnel).
revoke all on function public.auto_confirm_signup_email() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.create_trial_subscription() from public, anon, authenticated;
revoke all on function public.guard_sanctioned_owner() from public, anon, authenticated;
revoke all on function public.limit_trial() from public, anon, authenticated;
revoke all on function public.protect_business_verified() from public, anon, authenticated;
revoke all on function public.protect_listing_fields() from public, anon, authenticated;
revoke all on function public.protect_review() from public, anon, authenticated;
revoke all on function public.sync_listing_rating() from public, anon, authenticated;
revoke all on function public.sync_listing_video() from public, anon, authenticated;
revoke all on function public.touch_conversation() from public, anon, authenticated;

-- 5) Aides RLS basées sur auth.uid() : pas d'accès anonyme inutile.
--    listing_is_public/business_is_visible/public_listing_cover_image restent
--    exécutables par anon car les politiques publiques les appellent pour les
--    visiteurs ; ils ne retournent que des informations déjà publiques.
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;
revoke all on function public.is_conversation_participant(uuid) from public, anon;
grant execute on function public.is_conversation_participant(uuid) to authenticated, service_role;
revoke all on function public.owns_listing(uuid) from public, anon;
grant execute on function public.owns_listing(uuid) to authenticated, service_role;

-- 6) platform_settings : la clé Google Maps ne doit plus être lisible
--    publiquement. Les administrateurs conservent l'accès via leur politique.
drop policy if exists "Public reads settings" on public.platform_settings;
create policy "Public reads settings"
  on public.platform_settings
  for select
  to anon, authenticated
  using (key <> 'maps_api_key');

-- 7) Messages : un participant ne peut marquer lus que les messages reçus,
--    jamais modifier le contenu/expéditeur/rôle/conversation d'un message.
drop policy if exists "Participants update messages" on public.messages;
create policy "Participants update messages"
  on public.messages
  for update
  to authenticated
  using (
    public.is_conversation_participant(conversation_id)
    and sender_id is distinct from (select auth.uid())
  )
  with check (
    public.is_conversation_participant(conversation_id)
    and sender_id is distinct from (select auth.uid())
  );

create or replace function public.protect_message_fields()
returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  conv_owner uuid;
  conv_client uuid;
begin
  if auth.role() = 'service_role' or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- Messages anonymes (sender_id NULL, créés par send_anonymous_message) :
    -- ne pas toucher. Pour un utilisateur connecté, le rôle d'expéditeur est
    -- déduit de la conversation, jamais de la valeur envoyée par le client.
    if new.sender_id is not null and auth.uid() is not null then
      select owner_id, client_id into conv_owner, conv_client
        from public.conversations where id = new.conversation_id;
      if auth.uid() = conv_owner then
        new.sender_role := 'owner';
      elsif auth.uid() = conv_client then
        new.sender_role := 'client';
      end if;
    end if;
    return new;
  end if;

  -- UPDATE : seul is_read false -> true par le destinataire est autorisé.
  new.conversation_id := old.conversation_id;
  new.sender_id := old.sender_id;
  new.sender_role := old.sender_role;
  new.body := old.body;
  new.image_url := old.image_url;
  new.created_at := old.created_at;
  if new.is_read is distinct from old.is_read
     and not (old.is_read = false and new.is_read = true) then
    new.is_read := old.is_read;
  end if;
  return new;
end;
$$;
revoke all on function public.protect_message_fields() from public, anon, authenticated;
drop trigger if exists protect_message_fields on public.messages;
create trigger protect_message_fields
  before insert or update on public.messages
  for each row execute function public.protect_message_fields();

-- 8) Conversations : les participants ne peuvent pas réécrire l'identité de
--    la conversation (owner/client/annonce/établissement/coordonnées client).
create or replace function public.protect_conversation_fields()
returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if auth.role() = 'service_role' or public.is_admin() then
    return new;
  end if;
  new.owner_id := old.owner_id;
  new.client_id := old.client_id;
  new.listing_id := old.listing_id;
  new.business_id := old.business_id;
  new.client_name := old.client_name;
  new.client_email := old.client_email;
  new.client_phone := old.client_phone;
  new.created_at := old.created_at;
  return new;
end;
$$;
revoke all on function public.protect_conversation_fields() from public, anon, authenticated;
drop trigger if exists protect_conversation_fields on public.conversations;
create trigger protect_conversation_fields
  before update on public.conversations
  for each row execute function public.protect_conversation_fields();

-- 9) Profils : rôle et sanctions ne peuvent être modifiés que par un
--    administrateur ou service_role, en plus du contrôle déjà présent en RLS.
create or replace function public.protect_profile_sensitive_fields()
returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if auth.role() = 'service_role' or public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.role := 'user';
    new.is_suspended := false;
    new.suspended_at := null;
    new.suspension_reason := null;
    new.banned_at := null;
    new.ban_reason := null;
  else
    new.role := old.role;
    new.is_suspended := old.is_suspended;
    new.suspended_at := old.suspended_at;
    new.suspension_reason := old.suspension_reason;
    new.banned_at := old.banned_at;
    new.ban_reason := old.ban_reason;
  end if;
  return new;
end;
$$;
revoke all on function public.protect_profile_sensitive_fields() from public, anon, authenticated;
drop trigger if exists protect_profile_sensitive_fields on public.profiles;
create trigger protect_profile_sensitive_fields
  before insert or update on public.profiles
  for each row execute function public.protect_profile_sensitive_fields();

-- 10) Réponses secrètes : dérivation côté serveur (bcrypt salé, coût 12) via
--     pgcrypto. Le navigateur n'envoie plus de SHA-256 et ne reçoit jamais
--     l'empreinte. Seul le compte connecté peut écrire ses propres empreintes.
create or replace function public.set_security_secrets(p_answer text, p_phrase text)
returns void
language plpgsql security definer set search_path = pg_catalog, public, extensions as $$
declare
  caller uuid := auth.uid();
  clean_answer text := nullif(btrim(coalesce(p_answer, '')), '');
  clean_phrase text := nullif(btrim(coalesce(p_phrase, '')), '');
begin
  if caller is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if clean_answer is null and clean_phrase is null then
    raise exception 'At least one secret is required' using errcode = '22023';
  end if;
  update public.profiles
     set secret_answer_hash = case when clean_answer is null then secret_answer_hash
                                   else extensions.crypt(clean_answer, extensions.gen_salt('bf', 12)) end,
         secret_phrase_hash = case when clean_phrase is null then secret_phrase_hash
                                   else extensions.crypt(clean_phrase, extensions.gen_salt('bf', 12)) end
   where id = caller;
end;
$$;
revoke all on function public.set_security_secrets(text, text) from public, anon;
grant execute on function public.set_security_secrets(text, text) to authenticated;

-- 11) Optimisation init-plan : (select auth.uid()) évalué une seule fois.
--     Même sémantique, expressions recréées à l'identique hors encapsulation.
drop policy if exists "Owners delete business" on public.businesses;
create policy "Owners delete business" on public.businesses for delete to authenticated using (owner_id = (select auth.uid()));
drop policy if exists "Owners insert business" on public.businesses;
create policy "Owners insert business" on public.businesses for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists "Owners read own business" on public.businesses;
create policy "Owners read own business" on public.businesses for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists "Owners update business" on public.businesses;
create policy "Owners update business" on public.businesses for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

drop policy if exists "Clients create conversations" on public.conversations;
create policy "Clients create conversations" on public.conversations for insert to authenticated with check (client_id = (select auth.uid()));
drop policy if exists "Clients read own conversations" on public.conversations;
create policy "Clients read own conversations" on public.conversations for select to authenticated using (client_id = (select auth.uid()));
drop policy if exists "Owners read conversations" on public.conversations;
create policy "Owners read conversations" on public.conversations for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists "Owners update conversations" on public.conversations;
create policy "Owners update conversations" on public.conversations for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

drop policy if exists "Users delete own favorites" on public.favorites;
create policy "Users delete own favorites" on public.favorites for delete to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Users insert own favorites" on public.favorites;
create policy "Users insert own favorites" on public.favorites for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Users read own favorites" on public.favorites;
create policy "Users read own favorites" on public.favorites for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Owners read own events" on public.listing_events;
create policy "Owners read own events" on public.listing_events for select to authenticated using (exists (select 1 from public.businesses b where b.id = listing_events.business_id and b.owner_id = (select auth.uid())));

drop policy if exists "Owners delete images" on public.listing_images;
create policy "Owners delete images" on public.listing_images for delete to authenticated using (owner_id = (select auth.uid()));
drop policy if exists "Owners insert images" on public.listing_images;
create policy "Owners insert images" on public.listing_images for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists "Owners read own images" on public.listing_images;
create policy "Owners read own images" on public.listing_images for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists "Owners update images" on public.listing_images;
create policy "Owners update images" on public.listing_images for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

drop policy if exists "Owners delete own listings" on public.listings;
create policy "Owners delete own listings" on public.listings for delete to authenticated using (owner_id = (select auth.uid()));
drop policy if exists "Owners insert listings" on public.listings;
create policy "Owners insert listings" on public.listings for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists "Owners read own listings" on public.listings;
create policy "Owners read own listings" on public.listings for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists "Owners update own listings" on public.listings;
create policy "Owners update own listings" on public.listings for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

drop policy if exists "Participants send messages" on public.messages;
create policy "Participants send messages" on public.messages for insert to authenticated with check ((sender_id = (select auth.uid())) and public.is_conversation_participant(conversation_id));

drop policy if exists "Users delete own notifications" on public.notifications;
create policy "Users delete own notifications" on public.notifications for delete to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Users read own notifications" on public.notifications;
create policy "Users read own notifications" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Users update own notifications" on public.notifications;
create policy "Users update own notifications" on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "Owners read own payments" on public.payments;
create policy "Owners read own payments" on public.payments for select to authenticated using (owner_id = (select auth.uid()));

drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check (((select auth.uid()) = id) and (not (role is distinct from public.get_user_role((select auth.uid())))) and (not (is_suspended is distinct from public.get_user_suspended((select auth.uid())))) and (not (banned_at is distinct from public.get_user_banned_at((select auth.uid())))));

drop policy if exists "Anyone can create a report" on public.reports;
create policy "Anyone can create a report" on public.reports for insert to anon, authenticated with check (((reporter_id is null) or (reporter_id = (select auth.uid()))) and (status = 'pending'::text) and (listing_id is not null) and (length(trim(both from reason)) >= 3));
drop policy if exists "Users read own reports" on public.reports;
create policy "Users read own reports" on public.reports for select to authenticated using (reporter_id = (select auth.uid()));

drop policy if exists "Owners delete dishes" on public.restaurant_dishes;
create policy "Owners delete dishes" on public.restaurant_dishes for delete to authenticated using (owner_id = (select auth.uid()));
drop policy if exists "Owners insert dishes" on public.restaurant_dishes;
create policy "Owners insert dishes" on public.restaurant_dishes for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists "Owners read own dishes" on public.restaurant_dishes;
create policy "Owners read own dishes" on public.restaurant_dishes for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists "Owners update dishes" on public.restaurant_dishes;
create policy "Owners update dishes" on public.restaurant_dishes for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

drop policy if exists "Authenticated create reviews" on public.reviews;
create policy "Authenticated create reviews" on public.reviews for insert to authenticated with check (author_id = (select auth.uid()));
drop policy if exists "Authors delete own reviews" on public.reviews;
create policy "Authors delete own reviews" on public.reviews for delete to authenticated using (author_id = (select auth.uid()));
drop policy if exists "Authors read own reviews" on public.reviews;
create policy "Authors read own reviews" on public.reviews for select to authenticated using (author_id = (select auth.uid()));
drop policy if exists "Authors update own reviews" on public.reviews;
create policy "Authors update own reviews" on public.reviews for update to authenticated using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));

drop policy if exists "Owners read own subscriptions" on public.subscriptions;
create policy "Owners read own subscriptions" on public.subscriptions for select to authenticated using (owner_id = (select auth.uid()));

drop policy if exists "Owners read own licenses" on public.user_licenses;
create policy "Owners read own licenses" on public.user_licenses for select to authenticated using (owner_id = (select auth.uid()));

drop policy if exists "Owners delete own videos" on public.videos;
create policy "Owners delete own videos" on public.videos for delete to authenticated using ((owner_id = (select auth.uid())) or public.is_admin());
drop policy if exists "Owners insert own videos" on public.videos;
create policy "Owners insert own videos" on public.videos for insert to authenticated with check ((owner_id = (select auth.uid())) or public.is_admin());
drop policy if exists "Owners update own videos" on public.videos;
create policy "Owners update own videos" on public.videos for update to authenticated using ((owner_id = (select auth.uid())) or public.is_admin()) with check ((owner_id = (select auth.uid())) or public.is_admin());

-- 12) Index sur les clés étrangères qui en sont dépourvues (tables petites :
--     création rapide et non bloquante en pratique).
create index if not exists idx_admin_logs_admin_id on public.admin_logs (admin_id);
create index if not exists idx_businesses_country_code on public.businesses (country_code);
create index if not exists idx_conversations_business_id on public.conversations (business_id);
create index if not exists idx_conversations_listing_id on public.conversations (listing_id);
create index if not exists idx_favorites_listing_id on public.favorites (listing_id);
create index if not exists idx_listing_events_listing_id on public.listing_events (listing_id);
create index if not exists idx_listing_events_viewer_id on public.listing_events (viewer_id);
create index if not exists idx_listing_images_owner_id on public.listing_images (owner_id);
create index if not exists idx_listings_country_code on public.listings (country_code);
create index if not exists idx_messages_sender_id on public.messages (sender_id);
create index if not exists idx_payments_business_id on public.payments (business_id);
create index if not exists idx_payments_plan_id on public.payments (plan_id);
create index if not exists idx_payments_subscription_id on public.payments (subscription_id);
create index if not exists idx_profiles_country_code on public.profiles (country_code);
create index if not exists idx_reports_listing_id on public.reports (listing_id);
create index if not exists idx_reports_reporter_id on public.reports (reporter_id);
create index if not exists idx_restaurant_dishes_owner_id on public.restaurant_dishes (owner_id);
create index if not exists idx_reviews_author_id on public.reviews (author_id);
create index if not exists idx_subscriptions_owner_id on public.subscriptions (owner_id);
create index if not exists idx_subscriptions_plan_id on public.subscriptions (plan_id);
create index if not exists idx_user_licenses_business_id on public.user_licenses (business_id);
create index if not exists idx_user_licenses_owner_id on public.user_licenses (owner_id);
create index if not exists idx_user_licenses_plan_id on public.user_licenses (plan_id);
create index if not exists idx_videos_business_id on public.videos (business_id);
create index if not exists idx_visitor_country_events_country_code on public.visitor_country_events (country_code);
create index if not exists idx_visitor_country_events_user_id on public.visitor_country_events (user_id);
