create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.schedule('zaina-whatsapp-offers','*/5 * * * *',$job$
 select net.http_post(
  url:='https://ibhcrmgcsuenqzfbjinf.supabase.co/functions/v1/zaina-whatsapp',
  headers:=jsonb_build_object('content-type','application/json','x-zaina-worker',token::text),
  body:='{}'::jsonb,timeout_milliseconds:=60000)
 from z_store.wa_worker where ready and exists(
  select 1 from public.promotions p cross join z_store.wa_consent c
  where p.is_active and p.whatsapp_campaign and c.subscribed
  and greatest(p.created_at,p.starts_at) between greatest(now()-interval '24 hours',c.changed_at) and now()
  and (p.ends_at is null or p.ends_at>now())
  and not exists(select 1 from z_store.wa_delivery d where d.promo=p.id and d.recipient=c.recipient)
 );
$job$);
