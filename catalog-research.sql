-- One finite, private snapshot. No inventory data is written by the researcher.
create table z_store.research (
 id uuid primary key, original jsonb not null, ticket uuid unique,
 started timestamptz, finished timestamptz, result jsonb, applied jsonb
);
alter table z_store.research enable row level security;
revoke all on z_store.research from public, anon, authenticated;
insert into z_store.research(id,original)
select id,to_jsonb(p) from (select id,barcode,name_ar,name_en,brand,category,subcategory,
 size_label,country_of_origin,manufacturer,description_ar,description_en,benefits_ar,benefits_en,
 active_ingredients_ar,active_ingredients_en,usage_ar,usage_en,warnings_ar,warnings_en,skin_type_ar,skin_type_en
 from public.products) p;
create function public.zaina_research(ticket_id uuid, report jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare item jsonb;
begin
 if report is null then
  update z_store.research set started=now() where ticket=ticket_id and started is null and finished is null returning original into item;
  return item;
 end if;
 update z_store.research set result=report,finished=now(),ticket=null where ticket=ticket_id and started is not null and finished is null;
 return to_jsonb(found);
end $$;
revoke all on function public.zaina_research(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.zaina_research(uuid,jsonb) to service_role;
create function z_store.start_research(batch integer) returns integer
language plpgsql security definer set search_path='' as $$
declare t record; n integer:=0;
begin
 for t in update z_store.research set ticket=gen_random_uuid()
 where id in (select id from z_store.research where ticket is null and started is null and finished is null
 order by case when original->>'name_ar' ilike 'CeraVe moisturizing cream%' then 0
 when original->>'name_ar' ilike 'sensodyne fluoride%' then 1
 when original->>'name_ar' ilike 'Beurer classic%' then 2
 when original->>'active_ingredients_ar' is null then 3 else 4 end,id limit batch for update skip locked) returning ticket loop
 perform net.http_post(url:='https://ibhcrmgcsuenqzfbjinf.supabase.co/functions/v1/catalog-research',
 headers:=jsonb_build_object('Content-Type','application/json'),body:=jsonb_build_object('ticket',t.ticket),timeout_milliseconds:=110000);
 n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function z_store.start_research(integer) from public,anon,authenticated;
