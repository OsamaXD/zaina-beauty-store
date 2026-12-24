create table z_store.catalog_version(id boolean primary key check(id),tag uuid default gen_random_uuid());
alter table z_store.catalog_version enable row level security;
revoke all on z_store.catalog_version from public,anon,authenticated;
insert into z_store.catalog_version(id) values(true);
create function z_store.catalog_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update z_store.catalog_version set tag=gen_random_uuid() where id = true;
 return null;
end $$;
revoke all on function z_store.catalog_changed() from public,anon,authenticated;
do $$declare tbl text;
begin
 foreach tbl in array array['public.products','public.product_expiry','public.promotions','public.store_settings','z_store.logos','z_store.rules','z_store.options'] loop
 execute format('create trigger zaina_changed after insert or update or delete on %s for each statement execute function z_store.catalog_changed()',tbl);
 end loop;
end $$;
create function public.zaina_catalog_version() returns uuid language sql stable security definer set search_path='' as $$
select tag from z_store.catalog_version
$$;
revoke all on function public.zaina_catalog_version() from public;
grant execute on function public.zaina_catalog_version() to anon,authenticated;
