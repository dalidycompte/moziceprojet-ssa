-- Bucket public « videos » : lecture publique, écriture réservée au propriétaire du dossier.
create policy "Public read videos bucket"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'videos');

create policy "Authenticated upload videos bucket"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'videos' and (storage.foldername(name))[1] = (auth.uid())::text);

create policy "Owners update videos bucket"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'videos' and (storage.foldername(name))[1] = (auth.uid())::text);

create policy "Owners delete videos bucket"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'videos' and (storage.foldername(name))[1] = (auth.uid())::text);
