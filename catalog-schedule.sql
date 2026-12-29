create function public.zaina_suggestion(item uuid,identity jsonb) returns jsonb
language sql stable security definer set search_path='' as $$
 select result from z_store.research where id=item
 and (auth.jwt()->'app_metadata'->>'role')='admin'
 and result->>'success'='true' and result->>'match'='exact'
 and btrim(original->>'name_ar')=identity->>'name'
 and btrim(coalesce(original->>'barcode',''))=identity->>'barcode'
 and btrim(coalesce(original->>'brand',''))=identity->>'brand'
 and btrim(coalesce(original->>'size_label',''))=identity->>'size'
$$;
revoke all on function public.zaina_suggestion(uuid,jsonb) from public,anon;
grant execute on function public.zaina_suggestion(uuid,jsonb) to authenticated;

-- Retain failed diagnostics. Retry only failed quota/discontinued-model probes.
alter table z_store.research add column previous_attempt jsonb;
update z_store.research set previous_attempt=result,result=null,started=null,finished=null
 where result->>'status' in ('429','404');
create table z_store.research_window as select now()+interval '24 hours' as next_run,
 now()+interval '8 days' as deadline,0 as pauses;
revoke all on z_store.research_window from public,anon,authenticated;
create function z_store.tick_research() returns void language plpgsql security definer set search_path='' as $$
declare w z_store.research_window; last_result jsonb;
begin
 select * into w from z_store.research_window for update;
 if now()>=w.deadline or w.pauses>=7 or not exists(select from z_store.research where finished is null)
 then perform cron.unschedule('zaina-research'); return; end if;
 if now()<w.next_run then return; end if;
 if exists(select from z_store.research where ticket is not null) then
   if now()>w.next_run+interval '10 minutes' then perform cron.unschedule('zaina-research'); end if;
   return;
 end if;
 select result into last_result from z_store.research order by finished desc nulls last limit 1;
 if last_result ? 'status' or last_result->>'error'='network' then
   if coalesce(last_result->>'status','429') not in ('429','503','500') then
     perform cron.unschedule('zaina-research');return;
   end if;
   update z_store.research set previous_attempt=result,result=null,started=null,finished=null
    where id=(select id from z_store.research order by finished desc nulls last limit 1);
   update z_store.research_window set next_run=now()+interval '24 hours',pauses=pauses+1;
   return;
 end if;
 if (select count(*) from (select result from z_store.research where finished is not null order by finished desc limit 5) s where result->>'success'='false')=5
 then perform cron.unschedule('zaina-research');return;end if;
 update z_store.research_window set next_run=now()+interval '50 seconds';
 perform z_store.start_research(1);
end $$;
revoke all on function z_store.tick_research() from public,anon,authenticated;
select cron.schedule('zaina-research','* * * * *','select z_store.tick_research()');
