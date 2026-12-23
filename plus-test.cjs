const {PGlite}=require('@electric-sql/pglite'),fs=require('fs'),assert=require('node:assert/strict')
;(async()=>{
const db=new PGlite(),read=f=>fs.readFileSync(f,'utf8')
await db.exec(read('schema.sql').split('create table if not exists public.products')[1].split('create index')[0].replace(/^/,'create table public.products')+`
create schema auth; create role anon; create role authenticated;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create function public.is_nura_admin() returns boolean language sql as $$select current_setting('test.admin',true)='yes'$$;
alter table products add brand text;alter table orders add discount_jod numeric,add coupon_code text;
create table promotions(id uuid,code text,discount_value numeric,discount_type text,promotion_type text,target text,is_active boolean,starts_at timestamptz,ends_at timestamptz);
insert into store_settings values('checkout','{"delivery_fee_jod":2.5}',now());
insert into products(name_ar,price_jod,category,stock) values('Cream',40,'skincare',99);`)
await db.exec(read('store_plus.sql'))
const row=async(q,args=[])=> (await db.query(q,args)).rows[0]
const pid=(await row('select id from products')).id
async function buy(phone,price,fee,code=null){
await db.query('update products set price_jod=$1',[price])
const r=await row("select * from place_nura_order('Test',$1,'Amman','Test','Test Street','cod',$2,null,$3)",[phone,JSON.stringify([{product_id:pid,quantity:1}]),code])
assert.equal(+r.delivery_fee_jod,fee);return r
}
const rpc=async(op,arg={})=>(await row('select zaina_store($1,$2) r',[op,JSON.stringify(arg)])).r
await buy('0790000000',40,2.5);await buy('+962790000000',41,2.5)
await buy('0790000001',40.01,0);await buy('00962790000001',50,2.5)
await buy('790000002',25,2.5);await buy('0790000002',70,2.5)
await db.exec("insert into promotions(code,discount_type,discount_value,promotion_type,is_active) values('FIVE','fixed',5,'coupon',true)")
await buy('0790000003',45,2.5,'FIVE')
await buy('0790000011',41,0);await db.exec("update orders set order_status='cancelled' where phone='0790000011'");await buy('0790000011',41,0)
await rpc('home');await assert.rejects(rpc('gift',{amount:5}))
await db.exec("set test.uid='11111111-1111-1111-1111-111111111111'")
await assert.rejects(rpc('report'))
await db.exec("set test.admin='yes'")
await rpc('logo',{brand:'test',url:'https://example.org/brand.png'});await rpc('bag',{items:[{id:pid,qty:1}]})
await rpc('cost',{pid,cost:5});await rpc('rules',{earn:1,redeem:10})
const gift=await rpc('gift',{amount:10})
const sale=await buy('0790000004',51,0,gift)
await assert.rejects(buy('0790000005',51,0,gift))
assert.equal(await rpc('track',{id:sale.order_id,number:sale.order_number}),'new')
await db.exec("update orders set order_status='delivered'")
assert.equal((await rpc('home')).points,41)
await buy('0790000006',60,2.5,'POINTS')
await rpc('review',{pid,stars:5,body:'good'})
await rpc('approve',{pid,uid:'11111111-1111-1111-1111-111111111111'})
assert.equal((await rpc('view',{pid}))[0].stars,5)
assert.equal(+(await rpc('report')).sales[sale.order_id],5)
console.log('PASS checkout, identity, threshold, coupon, tracking, permissions, rewards, gifts, reviews and cost')
await db.close()
})().catch(e=>{console.error(e.message,e.where,e.position);process.exit(1)})
