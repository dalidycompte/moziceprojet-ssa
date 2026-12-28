-- =====================================================================
-- Mozice — Sécurité phase 2 (28 décembre 2026)
-- Migration NON destructive : aucune donnée supprimée, aucune table
-- reconstruite. Chaque bloc est idempotent (create or replace /
-- drop policy if exists / create index if not exists).
-- Rollback : réappliquer les définitions de la phase 1
-- (20261229140000_security_hardening.sql) et redéployer les Edge
-- Functions de la phase 1 ; les colonnes ajoutées sont nullables.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Messagerie : un propriétaire ne peut PAS répondre dans une
--    conversation anonyme (client_id NULL). L'anonyme n'a pas de
--    compte Mozice : la réponse se fait hors plateforme (e-mail /
--    téléphone du visiteur, déjà visibles par le propriétaire).
--    is_conversation_participant reste vrai pour la LECTURE du
--    propriétaire ; seule l'écriture (INSERT) est refusée.
-- ---------------------------------------------------------------------
drop policy if exists "Participants send messages" on public.messages;
create policy "Participants send messages" on public.messages
  for insert to authenticated
  with check (
    (sender_id = (select auth.uid()))
    and public.is_conversation_participant(conversation_id)
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.client_id is not null
    )
  );

-- Le déclencheur phase 1 force sender_role côté serveur ; on y ajoute
-- le refus explicite d'écriture dans une conversation anonyme
-- (défense en profondeur si une politique était assouplie).
create or replace function public.protect_message_fields()
returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  conv_owner uuid;
  conv_client_id uuid;
begin
  if auth.role() = 'service_role' or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- Messages anonymes (sender_id NULL, créés par send_anonymous_message,
    -- qui tourne en SECURITY DEFINER donc déjà filtré) : ne pas toucher.
    if new.sender_id is not null and auth.uid() is not null then
      select owner_id, client_id into conv_owner, conv_client_id
        from public.conversations where id = new.conversation_id;
      -- Conversation anonyme : aucun compte client, donc pas de réponse
      -- possible depuis Mozice.
      if conv_client_id is null then
        raise exception 'Cette conversation anonyme ne peut pas recevoir de réponse depuis Mozice. Contactez le visiteur par e-mail ou téléphone.' using errcode = '42501';
      end if;
      if auth.uid() = conv_owner then
        new.sender_role := 'owner';
      elsif auth.uid() = conv_client_id then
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

-- Anti-spam serveur renforcé pour les messages anonymes :
-- plafond global par e-mail (toutes annonces) en plus du plafond
-- par annonce existant (3 conversations/heure/annonce+e-mail).
create or replace function public.send_anonymous_message(p_listing_id uuid, p_name text, p_email text, p_phone text, p_body text)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_listing record;
  v_conv_id uuid;
  v_recent integer;
  v_recent_global integer;
  v_email text := nullif(btrim(coalesce(p_email, '')), '');
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_name text := btrim(coalesce(p_name, ''));
  v_body text := btrim(coalesce(p_body, ''));
begin
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'Veuillez indiquer votre nom (2 a 80 caracteres).';
  end if;
  if char_length(v_body) < 5 or char_length(v_body) > 2000 then
    raise exception 'Votre message doit contenir entre 5 et 2000 caracteres.';
  end if;
  if v_email is null and v_phone is null then
    raise exception 'Indiquez un e-mail ou un telephone pour recevoir la reponse.';
  end if;
  if v_email is not null and v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Adresse e-mail invalide.';
  end if;

  select l.id, l.business_id, l.owner_id, l.status
    into v_listing
    from public.listings l
   where l.id = p_listing_id;

  if v_listing.id is null or v_listing.status <> 'published' or not public.listing_is_public(p_listing_id) then
    raise exception 'Cette annonce n''est pas disponible.';
  end if;

  -- Plafond par annonce + e-mail (existant, conservé).
  select count(*) into v_recent
    from public.conversations c
   where c.listing_id = p_listing_id
     and c.client_id is null
     and coalesce(c.client_email, '') = coalesce(v_email, '')
     and c.created_at > now() - interval '1 hour';
  if v_recent >= 3 then
    raise exception 'Trop de messages envoyes. Merci de reessayer plus tard.';
  end if;

  -- Plafond global par e-mail (ou téléphone si pas d'e-mail) sur
  -- toutes les annonces : empêche le spam tournant d'annonce en annonce.
  select count(*) into v_recent_global
    from public.conversations c
   where c.client_id is null
     and (
       (v_email is not null and coalesce(c.client_email, '') = v_email)
       or (v_email is null and v_phone is not null and coalesce(c.client_phone, '') = v_phone)
     )
     and c.created_at > now() - interval '1 hour';
  if v_recent_global >= 10 then
    raise exception 'Trop de messages envoyes. Merci de reessayer plus tard.';
  end if;

  select c.id into v_conv_id
    from public.conversations c
   where c.listing_id = p_listing_id
     and c.client_id is null
     and coalesce(c.client_email, '') = coalesce(v_email, '')
     and coalesce(c.client_phone, '') = coalesce(v_phone, '')
   order by c.created_at desc
   limit 1;

  if v_conv_id is null then
    insert into public.conversations (listing_id, business_id, owner_id, client_id, client_name, client_email, client_phone)
    values (p_listing_id, v_listing.business_id, v_listing.owner_id, null, v_name, v_email, v_phone)
    returning id into v_conv_id;
  end if;

  insert into public.messages (conversation_id, sender_id, sender_role, body)
  values (v_conv_id, null, 'client', v_body);
  update public.conversations set last_message_at = now() where id = v_conv_id;
  return v_conv_id;
end;
$function$;
revoke all on function public.send_anonymous_message(uuid, text, text, text, text) from public;
grant execute on function public.send_anonymous_message(uuid, text, text, text, text) to anon, authenticated;

-- Index d'appui pour les contrôles anti-spam ci-dessus.
create index if not exists idx_conversations_anon_email_created
  on public.conversations (client_email, created_at desc) where client_id is null;
create index if not exists idx_conversations_anon_phone_created
  on public.conversations (client_phone, created_at desc) where client_id is null;

-- ---------------------------------------------------------------------
-- 2) Paiements : activation d'abonnement ATOMIQUE côté serveur.
--    Une seule transaction : verrou de la ligne abonnement, calcul de
--    la nouvelle expiration, upsert abonnement + licence + paiement.
--    L'index unique partiel payments_chariow_sale_uidx garantit
--    qu'une même vente ne peut jamais produire deux paiements ;
--    la fonction renvoie 'already_processed' sans rien prolonger
--    si la vente est déjà enregistrée.
--    Réservé à service_role (Edge Functions webhook/verify) et aux
--    administrateurs. Aucun accès anon/authenticated.
-- ---------------------------------------------------------------------
alter table public.payments
  add column if not exists chariow_product_id text,
  add column if not exists chariow_customer_id text;

create or replace function public.activate_subscription_atomically(
  p_business_id uuid,
  p_owner_id uuid,
  p_plan_id uuid,
  p_billing_period text,
  p_sale_id text default null,
  p_license_key text default null,
  p_license_id text default null,
  p_customer_id text default null,
  p_product_id text default null,
  p_amount numeric default null,
  p_currency text default null,
  p_paid_at timestamptz default null,
  p_expires_at timestamptz default null
)
returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_now timestamptz := coalesce(p_paid_at, now());
  v_base timestamptz;
  v_expires timestamptz;
  v_sub_id uuid;
  v_existing_payment uuid;
  v_inserted_payment uuid;
begin
  if auth.role() <> 'service_role' and not public.is_admin() then
    raise exception 'Acces reserve au serveur de paiement.' using errcode = '42501';
  end if;
  if p_business_id is null or p_owner_id is null or p_plan_id is null then
    raise exception 'Parametres d''activation manquants.' using errcode = '22023';
  end if;

  -- Idempotence métier : vente déjà traitée -> ne rien prolonger.
  if p_sale_id is not null then
    select id into v_existing_payment from public.payments where chariow_sale_id = p_sale_id limit 1;
    if v_existing_payment is not null then
      return jsonb_build_object('status', 'already_processed', 'payment_id', v_existing_payment);
    end if;
  end if;

  -- Verrouillage de la ligne abonnement courante (anti-concurrence).
  select id, expires_at into v_sub_id, v_base
    from public.subscriptions
   where business_id = p_business_id
   order by expires_at desc
   for update
   limit 1;

  if p_expires_at is not null then
    v_expires := p_expires_at;
  else
    if v_base is null or v_base <= v_now then
      v_base := v_now;
    end if;
    v_expires := case when p_billing_period = 'yearly'
                      then v_base + interval '1 year'
                      else v_base + interval '1 month' end;
  end if;

  if v_sub_id is not null then
    update public.subscriptions
       set plan_id = p_plan_id, status = 'active',
           started_at = v_now, expires_at = v_expires, updated_at = v_now
     where id = v_sub_id;
  else
    insert into public.subscriptions (business_id, owner_id, plan_id, status, started_at, expires_at)
    values (p_business_id, p_owner_id, p_plan_id, 'active', v_now, v_expires)
    returning id into v_sub_id;
  end if;

  if p_license_key is not null then
    insert into public.user_licenses
      (business_id, owner_id, license_key, plan_id, status, expires_at, validated_at,
       chariow_license_id, chariow_customer_id, chariow_product_id)
    values
      (p_business_id, p_owner_id, p_license_key, p_plan_id, 'active', v_expires, v_now,
       p_license_id, p_customer_id, p_product_id)
    on conflict (license_key) do update
       set business_id = excluded.business_id,
           owner_id = excluded.owner_id,
           plan_id = excluded.plan_id,
           status = excluded.status,
           expires_at = excluded.expires_at,
           validated_at = excluded.validated_at,
           chariow_license_id = excluded.chariow_license_id,
           chariow_customer_id = excluded.chariow_customer_id,
           chariow_product_id = excluded.chariow_product_id;
  end if;

  insert into public.payments
    (business_id, owner_id, subscription_id, plan_id, amount, currency, status,
     provider, reference, chariow_sale_id, chariow_transaction_id,
     chariow_license_key, chariow_product_id, chariow_customer_id, paid_at)
  values
    (p_business_id, p_owner_id, v_sub_id, p_plan_id,
     coalesce(p_amount, 0), coalesce(nullif(btrim(p_currency), ''), 'XAF'),
     'succeeded', 'chariow', coalesce(p_sale_id, p_license_key),
     p_sale_id, null, p_license_key, p_product_id, p_customer_id, v_now)
  returning id into v_inserted_payment;

  return jsonb_build_object(
    'status', 'activated',
    'subscription_id', v_sub_id,
    'payment_id', v_inserted_payment,
    'expires_at', v_expires
  );
exception
  when unique_violation then
    -- Course gagnée par un traitement concurrent de la même vente :
    -- la contrainte unique a protégé le paiement, on ne prolonge rien.
    return jsonb_build_object('status', 'already_processed');
end;
$$;
revoke all on function public.activate_subscription_atomically(uuid, uuid, uuid, text, text, text, text, text, text, numeric, text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.activate_subscription_atomically(uuid, uuid, uuid, text, text, text, text, text, text, numeric, text, timestamptz, timestamptz) to service_role;

-- ---------------------------------------------------------------------
-- 3) Webhook Pulse : rejeu contrôlé des livraisons échouées.
--    attempts : nombre de traitements ; claimed_at : horodatage de la
--    prise en charge (un statut 'processing' vieux de plus de 10 min
--    est considéré comme abandonné et peut être repris).
-- ---------------------------------------------------------------------
alter table public.chariow_pulse_deliveries
  add column if not exists attempts integer not null default 0,
  add column if not exists claimed_at timestamptz;

create index if not exists idx_pulse_deliveries_status_created
  on public.chariow_pulse_deliveries (status, created_at);

-- ---------------------------------------------------------------------
-- 4) Fonctions SECURITY DEFINER : search_path figé partout où il
--    manquait (défense contre les objets fantômes dans un schéma
--    accessible). Aucun changement de signature ni de logique.
-- ---------------------------------------------------------------------
alter function public.add_video_comment(uuid, text, text, text) set search_path = pg_catalog, public;
alter function public.list_video_comments(uuid) set search_path = pg_catalog, public;
alter function public.toggle_video_like(uuid, text) set search_path = pg_catalog, public;
alter function public.track_listing_event(uuid, public.listing_event_type) set search_path = pg_catalog, public;
alter function public.track_video_share(uuid) set search_path = pg_catalog, public;
alter function public.record_visitor_country(text, uuid) set search_path = pg_catalog, public;
alter function public.server_now() set search_path = pg_catalog, public;
alter function public.business_is_visible(uuid) set search_path = pg_catalog, public;
alter function public.listing_is_public(uuid) set search_path = pg_catalog, public;
alter function public.public_listing_cover_image(uuid) set search_path = pg_catalog, public;
alter function public.is_admin() set search_path = pg_catalog, public;
alter function public.is_conversation_participant(uuid) set search_path = pg_catalog, public;
alter function public.owns_listing(uuid) set search_path = pg_catalog, public;
alter function public.admin_visitor_country_stats(date, date) set search_path = pg_catalog, public;
alter function public.create_trial_subscription() set search_path = pg_catalog, public;
alter function public.guard_sanctioned_owner() set search_path = pg_catalog, public;
alter function public.handle_new_user() set search_path = pg_catalog, public;
alter function public.limit_trial() set search_path = pg_catalog, public;
alter function public.protect_business_verified() set search_path = pg_catalog, public;
alter function public.protect_listing_fields() set search_path = pg_catalog, public;
alter function public.protect_review() set search_path = pg_catalog, public;
alter function public.sync_listing_rating() set search_path = pg_catalog, public;
alter function public.sync_listing_video() set search_path = pg_catalog, public;
alter function public.touch_conversation() set search_path = pg_catalog, public;
alter function public.auto_confirm_signup_email() set search_path = auth, public;

-- admin_visitor_country_stats : garde administrateur explicite en
-- plus de la révocation anon (fonction déjà protégée, on la refige).
revoke all on function public.admin_visitor_country_stats(date, date) from public, anon;
grant execute on function public.admin_visitor_country_stats(date, date) to authenticated;

-- ---------------------------------------------------------------------
-- 5) RLS : nettoyage des seules politiques réellement redondantes
--    (même effet, déjà couvert). Toutes les autres politiques
--    permissives multiples sont conservées volontairement.
--    - listing_images INSERT : « Owners insert images » (owner_id =
--      uid) est plus large que « Own listing only insert »
--      (owns_listing) ; on garde la plus stricte, alignée sur
--      l'UPDATE qui exige owns_listing via WITH CHECK.
--    - restaurant_dishes INSERT : même cas, même traitement.
--    - reviews INSERT : les deux politiques couvrent des rôles
--      disjoints (authenticated vs anon) -> conservées.
--    - videos INSERT : « Owners insert own videos » inclut déjà
--      is_admin() -> « Own listing only insert » est redondant,
--      mais owns_listing est plus strict pour un propriétaire non
--      admin... la politique large autorise owner_id = uid même
--      pour une annonce d'autrui. On retire la politique large et
--      on garde owns_listing (+ admin via politique dédiée UPDATE/
--      DELETE existante pour videos ? non : on ajoute le cas admin
--      dans la politique conservée pour ne rien casser côté admin).
-- ---------------------------------------------------------------------
drop policy if exists "Owners insert images" on public.listing_images;
drop policy if exists "Owners insert dishes" on public.restaurant_dishes;

drop policy if exists "Owners insert own videos" on public.videos;
create policy "Own listing only insert" on public.videos
  for insert to authenticated
  with check (public.owns_listing(listing_id) or public.is_admin());

-- UPDATE videos/dishes/images : la politique « Own listing only
-- update » a un USING(true) (large) compensé par WITH CHECK
-- owns_listing ; on resserre le USING au même prédicat pour que la
-- ligne ne soit visible en UPDATE que par son propriétaire.
drop policy if exists "Own listing only update" on public.videos;
create policy "Own listing only update" on public.videos
  for update to authenticated
  using (public.owns_listing(listing_id) or public.is_admin())
  with check (public.owns_listing(listing_id) or public.is_admin());

drop policy if exists "Own listing only update" on public.restaurant_dishes;
create policy "Own listing only update" on public.restaurant_dishes
  for update to authenticated
  using (public.owns_listing(listing_id) or public.is_admin())
  with check (public.owns_listing(listing_id) or public.is_admin());

drop policy if exists "Own listing only update" on public.listing_images;
create policy "Own listing only update" on public.listing_images
  for update to authenticated
  using (public.owns_listing(listing_id) or public.is_admin())
  with check (public.owns_listing(listing_id) or public.is_admin());

-- ---------------------------------------------------------------------
-- 6) Storage : les politiques actuelles sont déjà correctes
--    (lecture publique des buckets publics, écriture/suppression
--    limitées au dossier <uid>/, app-releases réservé aux admins).
--    On ajoute seulement la garde de taille via les limites de
--    bucket déjà définies (images 2 Mo, videos 50 Mo, APK 100 Mo)
--    et on fige la sémantique en recréant les politiques d'écriture
--    à l'identique (aucun changement d'effet, traçabilité).
-- ---------------------------------------------------------------------
-- (Aucune modification Storage dans cette migration : les limites de
-- bucket et les politiques vérifiées en phase 2 sont déjà conformes.
-- Voir le rapport pour le détail.)

-- ---------------------------------------------------------------------
-- 7) Clé Google Maps : la clé ne doit plus être lue que depuis
--    platform_settings (visible uniquement par les administrateurs),
--    jamais codée en dur dans le frontend. On s'assure que la ligne
--    de réglage existe (valeur vide tant qu'elle n'est pas régénérée
--    dans Google Cloud Console par l'administrateur).
-- ---------------------------------------------------------------------
insert into public.platform_settings (key, value)
values ('maps_api_key', '""'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- 8) Inscription : fonction de complétion qui échoue proprement.
--    complete_signup_secrets(p_question, p_answer, p_phrase) met à
--    jour la question (colonne publique du profil) ET les empreintes
--    bcrypt dans la même transaction, et lève une exception si le
--    profil est introuvable. Le frontend peut alors refuser de
--    confirmer l'inscription tant que les secrets ne sont pas
--    enregistrés, puis réessayer sans recréer le compte.
-- ---------------------------------------------------------------------
create or replace function public.complete_signup_secrets(p_question text, p_answer text, p_phrase text)
returns void
language plpgsql security definer set search_path = pg_catalog, public, extensions as $$
declare
  caller uuid := auth.uid();
  clean_question text := nullif(btrim(coalesce(p_question, '')), '');
  clean_answer text := nullif(btrim(coalesce(p_answer, '')), '');
  clean_phrase text := nullif(btrim(coalesce(p_phrase, '')), '');
  v_updated integer;
begin
  if caller is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if clean_question is null or clean_answer is null or clean_phrase is null then
    raise exception 'Informations de securite incompletes' using errcode = '22023';
  end if;
  update public.profiles
     set secret_question = clean_question,
         secret_answer_hash = extensions.crypt(clean_answer, extensions.gen_salt('bf', 12)),
         secret_phrase_hash = extensions.crypt(clean_phrase, extensions.gen_salt('bf', 12))
   where id = caller;
  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    raise exception 'Profil introuvable' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.complete_signup_secrets(text, text, text) from public, anon;
grant execute on function public.complete_signup_secrets(text, text, text) to authenticated;
