begin;
alter table public.store_settings enable row level security;
drop policy if exists "Read storefront showcase" on public.store_settings;
create policy "Read storefront showcase" on public.store_settings
for select to anon, authenticated using (key = 'showcase');
-- Existing admin policy grants writes. Restrict even if another permissive policy exists.
drop policy if exists "Protect showcase insert" on public.store_settings;
create policy "Protect showcase insert" on public.store_settings as restrictive
for insert to anon, authenticated with check (key <> 'showcase' or public.is_nura_admin());
drop policy if exists "Protect showcase update" on public.store_settings;
create policy "Protect showcase update" on public.store_settings as restrictive
for update to anon, authenticated using (key <> 'showcase' or public.is_nura_admin())
with check (key <> 'showcase' or public.is_nura_admin());
drop policy if exists "Protect showcase delete" on public.store_settings;
create policy "Protect showcase delete" on public.store_settings as restrictive
for delete to anon, authenticated using (key <> 'showcase' or public.is_nura_admin());
commit;
