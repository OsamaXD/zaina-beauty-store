begin;
set local lock_timeout = '3s';
set local statement_timeout = '20s';
create table if not exists public.product_expiry(
 product_id uuid primary key references public.products(id) on delete cascade,
 expires_on date not null
);
alter table public.product_expiry enable row level security;
revoke all on public.product_expiry from public,anon,authenticated;
grant select on public.product_expiry to anon,authenticated;
grant insert,update on public.product_expiry to authenticated;
drop policy if exists expiry_read on public.product_expiry;
create policy expiry_read on public.product_expiry for select to anon,authenticated
using (exists(select 1 from public.products p where p.id=product_id));
drop policy if exists expiry_admin on public.product_expiry;
create policy expiry_admin on public.product_expiry for all to authenticated
using(public.is_nura_admin()) with check(public.is_nura_admin());
create or replace function public.check_sale_expiry() returns trigger
language plpgsql security definer set search_path='' as $$
declare expiry date;
begin
 select expires_on into expiry from public.product_expiry where product_id=new.product_id for share;
 if expiry < (clock_timestamp() at time zone 'Asia/Amman')::date then
   raise exception 'انتهت صلاحية المنتج، تعذر إتمام الطلب' using errcode='23514';
 end if;
 return new;
end $$;
revoke execute on function public.check_sale_expiry() from public,anon,authenticated;
drop trigger if exists guard_sale_expiry on public.order_items;
create trigger guard_sale_expiry before insert or update of product_id,quantity on public.order_items
for each row execute function public.check_sale_expiry();
commit;
