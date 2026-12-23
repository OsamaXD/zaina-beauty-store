const {PGlite}=require('@electric-sql/pglite'),fs=require('fs'),assert=require('node:assert/strict')
;(async()=>{
 const db=new PGlite()
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema z_store;
 create table store_settings(key text,value jsonb,updated_at timestamptz);
 insert into store_settings values('checkout','{"delivery_fee_jod":2.5}',now());
 create table products(id uuid,is_active boolean,stock int,name_ar text);
 create table promotions(id uuid primary key default gen_random_uuid(),created_at timestamptz default now(),starts_at timestamptz,ends_at timestamptz,is_active boolean default true,title text,code text,promotion_type text,target text,discount_value numeric,discount_type text);`)
 await db.exec(fs.readFileSync('promotion_display.sql','utf8'))
 const scalar=async(sql,params=[])=>(await db.query(sql,params)).rows[0].v
 const task=(key,data)=>scalar("select zaina_wa_tasks($1,$2) v",[key,JSON.stringify(data)])
 const token=await scalar("select token v from z_store.wa_worker")
 assert.equal(await scalar('select zaina_wa_ready() v'),false)
 assert.equal(await scalar("select value->>'delivery_fee_jod' v from store_settings"),'2.5')
 assert.equal(await scalar("select has_function_privilege('anon','public.zaina_wa_tasks(text,jsonb)','execute') v"),false)
 await assert.rejects(task('claim',{token:'bad'}))
 const user={recipient:'1234567890',join:true,ts:Math.floor(Date.now()/1000)-100}
 await task('consent',user)
 await db.exec(`insert into promotions(whatsapp_campaign,promotion_type,code) values (true,'coupon','SAVE'),(false,'coupon','PRIVATE');insert into promotions(whatsapp_campaign,starts_at) values(true,now()+interval '1 day');`)
 const batch=await task('claim',{token})
 assert.equal(batch.length,1)
 assert.equal((await task('check',{...batch[0],token})).item,'SAVE')
 assert.equal((await task('claim',{token})).length,0)
 await task('consent',{...user,ts:user.ts+1,join:false})
 await task('consent',user)
 assert.equal(await task('check',{...batch[0],token}),null)
 await task('finish',{...batch[0],token,state:'skipped'})
 assert.equal(await scalar('select state v from z_store.wa_delivery'),'skipped')
 const {offerMessage,contactList,waLink}=await import('./whatsapp.js')
 const nums=contactList({whatsapp:'00962775566206',whatsapp_alt:'00962791420493'})
 assert.deepEqual(nums,['962775566206','962791420493'])
 const promo=offerMessage({title:'صيف',discount_value:10,discount_type:'percent',promotion_type:'coupon',code:'SAVE'},[])
 assert.match(promo,/10%.*SAVE/)
 assert.equal(new URL(waLink('',promo)).searchParams.get('text'),promo)
 console.log('PASS contacts, sharing, permission, consent, scheduling, deduplication and unsubscribe')
 await db.close()
})().catch(e=>{console.error(e.message,e.where);process.exit(1)})
