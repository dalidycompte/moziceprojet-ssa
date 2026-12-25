-- Messagerie accessible sans compte : sender_id devient nullable pour les visiteurs
alter table public.messages alter column sender_id drop not null;

create or replace function public.send_anonymous_message(
  p_listing_id uuid,
  p_name text,
  p_email text,
  p_phone text,
  p_body text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_listing record;
  v_conv_id uuid;
  v_recent integer;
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

  if v_listing.id is null or v_listing.status <> 'published' then
    raise exception 'Cette annonce n''est pas disponible.';
  end if;

  select count(*) into v_recent
    from public.conversations c
   where c.listing_id = p_listing_id
     and c.client_id is null
     and coalesce(c.client_email, '') = coalesce(v_email, '')
     and c.created_at > now() - interval '1 hour';

  if v_recent >= 3 then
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
$$;

revoke all on function public.send_anonymous_message(uuid, text, text, text, text) from public;
grant execute on function public.send_anonymous_message(uuid, text, text, text, text) to anon, authenticated;
