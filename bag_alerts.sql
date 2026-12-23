create table z_store.bag_alerts(
 uid uuid primary key, tag uuid unique default gen_random_uuid(), consent_at timestamptz, requested_at timestamptz not null default now(),
 recipient text check(recipient ~ '^[1-9][0-9]{7,14}$'), state text not null default 'pending'
);
alter table z_store.bag_alerts enable row level security;
revoke all on z_store.bag_alerts from public,anon,authenticated;
alter table z_store.wa_worker add column bag_ready boolean not null default false;
create function public.zaina_bag_alert(mode text) returns text language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t uuid;
begin
 if u is null then return null;end if;
 if mode='stop' then update z_store.bag_alerts set recipient=null,state='off' where uid=u;return 'off';end if;
 if not exists(select 1 from z_store.wa_worker where ready and bag_ready) then return null;end if;
 if mode='status' then return coalesce((select state from z_store.bag_alerts where uid=u),'off');end if;
 if mode='request' and exists(select 1 from z_store.bags where uid=u) then
  insert into z_store.bag_alerts(uid) values(u) on conflict(uid) do update set tag=gen_random_uuid(),recipient=null,state='pending',requested_at=now(),consent_at=null returning tag into t;
  return t::text;
 end if;
 return null;
end $$;
revoke all on function public.zaina_bag_alert(text) from public,anon;
grant execute on function public.zaina_bag_alert(text) to authenticated;
create function public.zaina_bag_worker(action_name text,payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare dest text:=payload->>'recipient';sent_at timestamptz:=to_timestamp((payload->>'ts')::bigint);batch jsonb;
begin
 if action_name='stop' then
  update z_store.bag_alerts set recipient=null,state='off' where recipient=dest and consent_at<=sent_at;
  return 'true';
 end if;
 if not exists(select from z_store.wa_worker where ready and bag_ready) then return '[]';end if;
 if action_name='join' then
  update z_store.bag_alerts a set state='waiting',recipient=dest,consent_at=sent_at where tag=(payload->>'tag')::uuid
   and state='pending' and requested_at>=now()-interval '30 minutes' and sent_at>=requested_at-interval '1 minute'
   and not exists(select from z_store.wa_consent c where c.recipient=dest and not c.subscribed and c.changed_at>=sent_at);
  return 'true';
 end if;
 if not exists(select from z_store.wa_worker where token::text=payload->>'token') then raise exception 'denied';end if;
 if action_name='claim' then
  with due as (select a.uid from z_store.bag_alerts a join z_store.bags b using(uid)
   where a.state='waiting' and greatest(a.consent_at,b.updated) between now()-interval '48 hours' and now()-interval '24 hours' order by b.updated limit 10 for update of a skip locked),
  claimed as (update z_store.bag_alerts a set state='sending' from due where a.uid=due.uid returning a.tag,a.recipient)
  select coalesce(jsonb_agg(claimed),'[]') into batch from claimed;return batch;
 elsif action_name='check' then
  return to_jsonb(exists(select from z_store.bag_alerts a join z_store.bags b using(uid)
    where a.tag=(payload->>'tag')::uuid and a.recipient=dest and a.state='sending' and b.updated<=now()-interval '24 hours'));
 elsif action_name='finish' then
  update z_store.bag_alerts set state=payload->>'state',recipient=null where tag=(payload->>'tag')::uuid and state='sending';
 end if;
 return 'true';
end $$;
revoke all on function public.zaina_bag_worker(text,jsonb) from public,anon,authenticated;
grant execute on function public.zaina_bag_worker(text,jsonb) to service_role;
create function z_store.cancel_bag_alert() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update z_store.bag_alerts set state='off',recipient=null where uid=new.uid;
 return null;
end $$;
revoke all on function z_store.cancel_bag_alert() from public,anon,authenticated;
create trigger bag_checkout after insert on z_store.sales for each row execute function z_store.cancel_bag_alert();
