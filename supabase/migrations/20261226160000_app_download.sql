-- APK public téléchargeable depuis le site web, géré par les administrateurs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'app-releases',
  'app-releases',
  true,
  100 * 1024 * 1024,
  array['application/vnd.android.package-archive']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Public read app releases"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'app-releases');

create policy "Admins upload app releases"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'app-releases' and public.is_admin());

create policy "Admins update app releases"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'app-releases' and public.is_admin())
  with check (bucket_id = 'app-releases' and public.is_admin());

create policy "Admins delete app releases"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'app-releases' and public.is_admin());

insert into public.platform_settings (key, value)
values
  ('app_download_url', 'null'::jsonb),
  ('app_download_version', 'null'::jsonb)
on conflict (key) do nothing;
