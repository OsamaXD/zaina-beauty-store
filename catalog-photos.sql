insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('catalog-photos','catalog-photos',true,2097152,array['image/webp','image/jpeg','image/png']);

create policy "Admins add catalog photos" on storage.objects
for insert to authenticated
with check (bucket_id='catalog-photos' and (select public.is_nura_admin())
  and name ~ '^[a-f0-9-]{36}\.(webp|jpg|png)$');
