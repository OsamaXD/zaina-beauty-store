alter table public.promotions
  add column if not exists show_badge boolean not null default true,
  add column if not exists show_banner boolean not null default false;
notify pgrst, 'reload schema';
alter table public.promotions add column if not exists whatsapp_campaign boolean not null default false;
update public.store_settings set value=value||'{"whatsapp":"962775566206","whatsapp_alt":"962791420493"}'::jsonb,updated_at=now() where key='checkout';

create table z_store.wa_consent (
 recipient text primary key check(recipient ~ '^[1-9][0-9]{7,14}$'),
 subscribed boolean not null,
 changed_at timestamptz not null
);
create table z_store.wa_delivery (
 promo uuid references public.promotions(id) on delete cascade,
 recipient text references z_store.wa_consent,
 state text not null default 'sending' check(state in ('sending','sent','failed','skipped')),
 claimed_at timestamptz not null default now(),
 primary key(promo,recipient)
);
alter table z_store.wa_consent enable row level security;
alter table z_store.wa_delivery enable row level security;
revoke all on z_store.wa_consent,z_store.wa_delivery from public,anon,authenticated;
create table z_store.wa_worker(id boolean primary key default true check(id),token uuid default gen_random_uuid(),ready boolean not null default false);
insert into z_store.wa_worker default values;
alter table z_store.wa_worker enable row level security;
revoke all on z_store.wa_worker from public,anon,authenticated;
create function public.zaina_wa_tasks(action_name text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 result jsonb;
 dest text:=payload->>'recipient';
 camp uuid:=(payload->>'promo')::uuid;
begin
 if action_name='consent' then
  insert into z_store.wa_consent values(dest,(payload->>'join')::boolean,to_timestamp((payload->>'ts')::bigint))
  on conflict(recipient) do update set subscribed=excluded.subscribed,changed_at=excluded.changed_at
  where z_store.wa_consent.changed_at<excluded.changed_at or (z_store.wa_consent.changed_at=excluded.changed_at and not excluded.subscribed);
  return 'true';
 end if;
 if not exists(select 1 from z_store.wa_worker where token::text=payload->>'token') then raise exception 'denied'; end if;
 case action_name
 when 'claim' then
  with batch as (
    select p.id,c.recipient from public.promotions p cross join z_store.wa_consent c
    where c.subscribed and p.whatsapp_campaign and p.is_active
    and greatest(p.created_at,p.starts_at) between greatest(now()-interval '24 hours',c.changed_at) and now()
    and (p.ends_at is null or p.ends_at>now())
    and not exists(select 1 from z_store.wa_delivery d where d.promo=p.id and d.recipient=c.recipient)
    order by p.created_at,c.recipient limit 10
   ), held as (
    insert into z_store.wa_delivery(promo,recipient) select * from batch on conflict do nothing returning promo,recipient
   ) select coalesce(jsonb_agg(to_jsonb(held)),'[]'::jsonb) into result from held; return result;
 when 'check' then
  return (select jsonb_build_object('title',p.title,'kind',p.promotion_type,'item',case when p.promotion_type='coupon' then p.code when p.promotion_type='brand' then p.target else pr.name_ar end,'amount',p.discount_value,'unit',p.discount_type,'until',p.ends_at)
    from public.promotions p join z_store.wa_delivery d on d.promo=p.id join z_store.wa_consent c on c.recipient=d.recipient
    left join public.products pr on pr.id::text=p.target
    where d.state='sending' and d.recipient=dest and p.id=camp and c.subscribed and p.whatsapp_campaign and p.is_active and (p.starts_at is null or p.starts_at<=now()) and (p.ends_at is null or p.ends_at>now())
    and (p.promotion_type<>'product' or (pr.is_active and pr.stock>0)));
 when 'finish' then
  update z_store.wa_delivery set state=payload->>'state' where promo=camp and recipient=dest and state='sending';
  return 'true';
 else raise exception 'unknown operation';
 end case;
end $$;
revoke all on function public.zaina_wa_tasks(text,jsonb) from public,anon,authenticated;
grant execute on function public.zaina_wa_tasks(text,jsonb) to service_role;
create function public.zaina_wa_ready() returns boolean language sql stable security definer set search_path='' as $$
 select ready from z_store.wa_worker
$$;
revoke all on function public.zaina_wa_ready() from public;
grant execute on function public.zaina_wa_ready() to anon,authenticated;
