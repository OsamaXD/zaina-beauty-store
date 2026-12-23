select cron.schedule('zaina-opt-in-reminders','15 * * * *',$job$
 select net.http_post(
 url:='https://ibhcrmgcsuenqzfbjinf.supabase.co/functions/v1/zaina-whatsapp',
 headers:=jsonb_build_object('content-type','application/json','x-zaina-worker',token::text,'x-zaina-kind','bag'),
 body:='{}'::jsonb,timeout_milliseconds:=60000)
 from z_store.wa_worker where ready and bag_ready and exists(
 select from z_store.bag_alerts a join z_store.bags b using(uid)
 where a.state='waiting' and greatest(a.consent_at,b.updated) between now()-interval '48 hours' and now()-interval '24 hours');
$job$);
