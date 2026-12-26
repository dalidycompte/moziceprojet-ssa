-- Génération automatique de l'APK (GitHub Actions) :
-- 1) le robot CI peut mettre à jour uniquement les clés de téléchargement;
-- 2) le robot CI peut téléverser/remplacer uniquement mozice/latest.apk.
-- La clé utilisée par le CI est la clé publishable (publique) : ces politiques
-- sont donc limitées au strict périmètre ci-dessous.

create policy "CI update app download settings"
  on public.platform_settings
  for update
  to anon, authenticated
  using (key in ('app_download_url', 'app_download_version'))
  with check (key in ('app_download_url', 'app_download_version'));

create policy "CI upload latest apk"
  on storage.objects
  for insert
  to anon, authenticated
  with check (bucket_id = 'app-releases' and name = 'mozice/latest.apk');

create policy "CI update latest apk"
  on storage.objects
  for update
  to anon, authenticated
  using (bucket_id = 'app-releases' and name = 'mozice/latest.apk')
  with check (bucket_id = 'app-releases' and name = 'mozice/latest.apk');

-- Le bouton du site doit pointer vers l'APK release 1.7.1 déjà publiée,
-- et non plus vers l'ancien APK de débogage.
insert into public.platform_settings (key, value)
values
  ('app_download_url', '"https://github.com/kianaprojet-oss/mozice/releases/download/android-1.7.1/Mozice-1.7.1.apk"'::jsonb),
  ('app_download_version', '"1.7.1"'::jsonb)
on conflict (key) do update
set value = excluded.value;
