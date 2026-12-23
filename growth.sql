create table z_store.options(
 id boolean primary key default true check(id), birthday numeric not null default 0 check(birthday between 0 and 100),
 reward int not null default 0 check(reward between 0 and 10000), trio uuid[] not null default '{}',
 cliq text default '' check(length(cliq)<=50), returns text default '' check(length(returns)<=1800)
);
insert into z_store.options default values;
create table z_store.members(
 uid uuid primary key, ref uuid unique default gen_random_uuid(), birthday text, rating int check(rating between 1 and 5),
 check(birthday is null or birthday=to_char(to_date('2000-'||birthday,'YYYY-MM-DD'),'MM-DD'))
);
alter table z_store.sales add column referrer uuid, add column referral_points int default 0, add column birthday_year int;
create table z_store.suppliers(id uuid primary key default gen_random_uuid(),name text unique not null check(length(trim(name)) between 1 and 120), contact text check(length(contact)<=160));
create table z_store.purchases(id uuid primary key default gen_random_uuid(),supplier uuid references z_store.suppliers not null,invoice text not null check(length(trim(invoice)) between 1 and 80),amount numeric(12,2) not null check(amount>0 and amount<100000000),purchased date not null, unique(supplier,invoice));
create table z_store.audit(id bigint generated always as identity primary key, actor uuid, at timestamptz default now(), entity text, action text, object_id text, fields text[]);
create table z_store.snapshots(day date primary key, data jsonb not null);
alter table z_store.options enable row level security;
alter table z_store.members enable row level security;
alter table z_store.suppliers enable row level security;
alter table z_store.purchases enable row level security;
alter table z_store.audit enable row level security;
alter table z_store.snapshots enable row level security;
revoke all on z_store.options,z_store.members,z_store.suppliers,z_store.purchases,z_store.audit,z_store.snapshots from public,anon,authenticated;
create function z_store.record_staff_edit() returns trigger language plpgsql security definer set search_path='' as $$
declare a jsonb:=to_jsonb(new);b jsonb:=to_jsonb(old);
begin
 if auth.uid() is not null and public.is_nura_admin() then
  insert into z_store.audit(actor,entity,action,object_id,fields)
  select auth.uid(),tg_table_name,tg_op,coalesce(x->>'id',x->>'key',x->>'pid',x->>'product_id',x->>'brand'),
   array(select k from jsonb_object_keys(x) k where a->k is distinct from b->k) from (select coalesce(a,b) x) t;
 end if;
 return null;
end $$;
revoke all on function z_store.record_staff_edit() from public,anon,authenticated;
do $$declare t text;
begin
 foreach t in array array['public.products','public.orders','public.product_expiry','public.promotions','public.store_settings','z_store.costs','z_store.options','z_store.rules','z_store.gifts','z_store.reviews','z_store.logos','z_store.suppliers','z_store.purchases'] loop
 execute format('create trigger zaina_log after insert or update or delete on %s for each row execute function z_store.record_staff_edit()',t);
 end loop;
end $$;
create function z_store.snapshot() returns void language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'Asia/Amman')::date;
begin
 insert into z_store.snapshots values(d,jsonb_build_object(
 'products',(select jsonb_agg(p) from public.products p),'expiry',(select jsonb_agg(e) from public.product_expiry e),
 'costs',(select jsonb_agg(c) from z_store.costs c),'settings',(select jsonb_agg(s) from public.store_settings s),
 'promotions',(select jsonb_agg(p) from public.promotions p),'suppliers',(select jsonb_agg(s) from z_store.suppliers s),
 'purchases',(select jsonb_agg(p) from z_store.purchases p),'options',(select jsonb_agg(s) from z_store.options s),
 'rules',(select jsonb_agg(s) from z_store.rules s),'logos',(select jsonb_agg(s) from z_store.logos s),
 'orders',(select jsonb_agg(to_jsonb(o)-'customer_note'-'customer_name'-'phone'-'address'-'area'-'city') from public.orders o),
 'lines',(select jsonb_agg(i) from public.order_items i))) on conflict(day) do nothing;
 delete from z_store.snapshots where day<d-13;
end $$;
revoke all on function z_store.snapshot() from public,anon,authenticated;
create or replace function z_store.points(u uuid) returns bigint language sql stable set search_path='' as $$
 select coalesce(sum(case when s.uid=u then (case when o.order_status='delivered' then s.earned else 0 end)-s.spent
 when s.referrer=u and o.order_status='delivered' then s.referral_points else 0 end),0)
 from z_store.sales s join public.orders o on s.oid=o.id where (s.uid=u or s.referrer=u) and o.order_status<>'cancelled'
$$;
create function public.zaina_tools(op text,arg jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); rec jsonb; oldid uuid; qty int; code text; price numeric; shop z_store.options%rowtype;
begin
 select * into shop from z_store.options;
 if op='public' then
  return jsonb_build_object('shop',to_jsonb(shop),'rating',(select round(avg(rating),1) from z_store.members),'count',(select count(rating) from z_store.members),
  'birthday',(select birthday from z_store.members where uid=u),'ref',(select ref from z_store.members where uid=u),
  'history',(select jsonb_agg(t) from (select o.order_number num,(select jsonb_agg(jsonb_build_object('id',i.product_id,'qty',i.quantity)) from public.order_items i where i.order_id=o.id) items
  from public.orders o join z_store.sales s on s.oid=o.id where s.uid=u and o.order_status<>'cancelled' order by o.created_at desc limit 8)t));
 end if;
 if u is null then raise exception 'يلزم تسجيل الدخول';end if;
 if op='rating' then
  if not exists(select 1 from z_store.sales s join public.orders o on o.id=s.oid where s.uid=u and o.order_status='delivered') then raise exception 'يمكن التقييم بعد استلام طلب من الحساب';end if;
  insert into z_store.members(uid,rating) values(u,(arg->>'rating')::int) on conflict(uid) do update set rating=excluded.rating;
  return 'true';
 elsif op='member' then
  insert into z_store.members(uid,birthday) values(u,nullif(arg->>'birthday','')) on conflict(uid) do update set birthday=coalesce(z_store.members.birthday,excluded.birthday);
  return 'true';
 end if;
 if public.is_nura_admin() is not true then raise exception 'غير مصرح';end if;
 case op
 when 'admin' then return jsonb_build_object(
 'audit',(select jsonb_agg(t) from (select * from z_store.audit order by id desc limit 100)t),
 'suppliers',(select jsonb_agg(s order by name) from z_store.suppliers s),
 'purchases',(select jsonb_agg(p order by purchased desc) from z_store.purchases p),
 'days',(select jsonb_agg(day order by day desc) from z_store.snapshots));
 when 'backup' then return (select data from z_store.snapshots where day=(arg->>'day')::date);
 when 'supplier' then insert into z_store.suppliers(name,contact) values(trim(arg->>'name'),arg->>'contact');
 when 'purchase' then insert into z_store.purchases(supplier,invoice,amount,purchased) values((arg->>'supplier')::uuid,trim(arg->>'invoice'),(arg->>'amount')::numeric,(arg->>'purchased')::date);
 when 'options' then
  if (arg->>'reward')::int>0 and not exists(select 1 from z_store.rules where redeem>0) then raise exception 'حددي قيمة استبدال النقاط أولاً';end if;
  update z_store.options set birthday=(arg->>'birthday')::numeric,reward=(arg->>'reward')::int,cliq=trim(arg->>'cliq'),returns=trim(arg->>'returns'),
  trio=array(select distinct x::uuid from jsonb_array_elements_text(arg->'trio') x);
 when 'import' then
  if jsonb_array_length(arg->'rows') not between 1 and 500 or octet_length(arg::text)>700000 then raise exception 'حجم الملف غير مدعوم';end if;
  if exists(select 1 from jsonb_array_elements(arg->'rows') r group by trim(r->>'barcode') having count(*)>1) then raise exception 'باركود مكرر';end if;
  lock table public.products in share row exclusive mode;
  for rec in select * from jsonb_array_elements(arg->'rows') loop
   code:=trim(rec->>'barcode');price:=(rec->>'price')::numeric;qty:=(rec->>'stock')::int;
   if code is null or code!~'^[A-Za-z0-9_-]{3,48}$' or price is null or price<0 or price>999999 or price<>round(price,2) or qty<0 then raise exception 'بيانات غير صالحة'; end if;
   if (select count(*) from public.products where barcode=code)>1 then raise exception 'باركود غير فريد';end if;
   select id into oldid from public.products where barcode=code;
   if oldid is distinct from (rec->>'id')::uuid then raise exception 'تغيرت بيانات المنتجات، أعيدي المعاينة';end if;
   if oldid is null then
    if coalesce(trim(rec->>'name'),'')='' or qty is null then raise exception 'الاسم والكمية مطلوبان للمنتج الجديد';end if;
    insert into public.products(barcode,name_ar,brand,category,price_jod,stock,is_active) values(code,rec->>'name',rec->>'brand',rec->>'category',price,qty,false);
   else
    update public.products set price_jod=price,stock=coalesce(qty,stock),updated_at=now() where id=oldid and price_jod=(rec->>'previous')::numeric and (qty is null or stock=(rec->>'before')::int);
    if not found then raise exception 'تغير السعر أو المخزون. أعيدي المعاينة';end if;
   end if;
  end loop;
 else raise exception 'unknown operation';end case;
 return 'true';
end $$;
revoke all on function public.zaina_tools(text,jsonb) from public;
grant execute on function public.zaina_tools(text,jsonb) to anon,authenticated;
CREATE OR REPLACE FUNCTION public.place_nura_order(p_customer_name text, p_phone text, p_city text, p_area text, p_address text, p_payment_method text, p_items jsonb, p_customer_note text DEFAULT NULL::text, p_coupon_code text DEFAULT NULL::text)
 RETURNS TABLE(order_id uuid, order_number bigint, subtotal_jod numeric, delivery_fee_jod numeric, total_jod numeric, discount_jod numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  opt z_store.options%rowtype;
  sponsor uuid;
  trio numeric:=0;
  today date:=(now() at time zone 'Asia/Amman')::date;
  bday integer;
  v_order_id uuid;
  v_order_number bigint;
  v_subtotal numeric(10,2) := 0;
  v_discount numeric(10,2) := 0;
  v_promo_discount numeric(10,2) := 0;
  v_coupon_discount numeric(10,2) := 0;
  v_delivery numeric(10,2) := 0;
  v_total numeric(10,2) := 0;
  v_item record;
  v_product public.products%rowtype;
  v_qty integer;
  v_unit_price numeric(10,2);
  v_line_discount numeric(10,2);
  v_coupon public.promotions%rowtype;
  v_coupon_clean text := upper(trim(coalesce(p_coupon_code,'')));
  v_best public.promotions%rowtype;
  v_phone_digits text;
  v_phone_normalized text;
  v_recent_orders integer;
  u uuid := auth.uid();
  r z_store.rules%rowtype;
  first_buy boolean;
  extra numeric := 0;
  bundle_value numeric;
  gift_id uuid;
  credit_used numeric := 0;
  spent_points integer := 0;
  waived boolean;
begin
  if length(trim(coalesce(p_customer_name,''))) < 2 then raise exception 'الاسم غير صالح'; end if;
  if length(regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g')) < 9 then raise exception 'رقم الهاتف غير صالح'; end if;
  if length(trim(coalesce(p_area,''))) < 2 or length(trim(coalesce(p_address,''))) < 5 then raise exception 'يرجى إدخال عنوان التوصيل كاملاً'; end if;
  if p_payment_method is null or p_payment_method not in ('cod','online') then raise exception 'طريقة الدفع غير مدعومة'; end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then raise exception 'السلة غير صالحة'; end if;
  if jsonb_array_length(p_items) = 0 then raise exception 'السلة فارغة'; end if;
  if jsonb_array_length(p_items) > 40 then raise exception 'عدد المنتجات يتجاوز الحد المسموح'; end if;

  -- Security: bound guest input before parsing, locking or writing.
  if length(coalesce(p_customer_name,'')) > 120 or length(coalesce(p_city,'')) > 100
     or length(coalesce(p_area,'')) > 150 or length(coalesce(p_address,'')) > 1000
     or length(coalesce(p_customer_note,'')) > 1000 or length(coalesce(p_coupon_code,'')) > 80
     or length(coalesce(p_phone,'')) > 40 then
    raise exception 'البيانات المدخلة تتجاوز الطول المسموح';
  end if;
  v_phone_digits := regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g');
  if p_phone !~ '^[0-9+() .-]+$' or length(v_phone_digits) not between 9 and 15 then
    raise exception 'رقم الهاتف غير صالح';
  end if;
  if octet_length(p_items::text) > 16000 or exists (
    select 1 from jsonb_array_elements(p_items) as a(item)
    where jsonb_typeof(item) is distinct from 'object'
       or jsonb_typeof(item->'product_id') is distinct from 'string'
       or coalesce(item->>'product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or jsonb_typeof(item->'quantity') is distinct from 'number'
       or coalesce(item->>'quantity','') !~ '^[1-9][0-9]?$'
       or case when coalesce(item->>'quantity','') ~ '^[1-9][0-9]?$' then (item->>'quantity')::integer > 50 else true end
  ) then raise exception 'بيانات المنتجات أو الكميات غير صالحة'; end if;

  -- A conservative per-phone throttle, canonicalized across Jordanian formats.
  -- Serialize concurrent requests for the same number. No customer data leaves the database.
  v_phone_normalized := z_store.phone(p_phone);
  perform pg_advisory_xact_lock(hashtextextended('zaina:checkout:'||v_phone_normalized,0));
  select count(*) into v_recent_orders from public.orders o
  cross join lateral (select regexp_replace(o.phone, '[^0-9]', '', 'g') as digits) n
  where o.created_at >= now()-interval '15 minutes'
    and (case
      when n.digits ~ '^00962[0-9]{9}$' then '0'||substr(n.digits,6)
      when n.digits ~ '^962[0-9]{9}$' then '0'||substr(n.digits,4)
      when n.digits ~ '^7[0-9]{8}$'
 then '0'||n.digits
      else n.digits end) = v_phone_normalized;
  if v_recent_orders >= 5 then
    raise exception 'تم بلوغ حد الطلبات المؤقت لهذا الرقم. يرجى المحاولة بعد قليل';
  end if;

  select * into opt from z_store.options;
  if p_payment_method='online' and coalesce(opt.cliq,'')='' then raise exception 'الدفع الإلكتروني غير مفعّل';end if;
  -- Lock inventory and calculate subtotal using database prices.
  for v_item in
    select (x->>'product_id')::uuid as product_id, sum((x->>'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) x group by (x->>'product_id')::uuid order by (x->>'product_id')::uuid
  loop
    v_qty := v_item.quantity;
    if v_qty is null or v_qty < 1 or v_qty > 50 then raise exception 'كمية غير صالحة'; end if;
    select * into v_product from public.products where id=v_item.product_id and is_active=true for update;
    if not found then raise exception 'أحد المنتجات لم يعد متاحاً'; end if;
    if v_product.stock < v_qty then raise exception 'الكمية المطلوبة غير متوفرة للمنتج: %',v_product.name_ar; end if;
    if v_product.id=any(opt.trio) then trio:=trio+(v_qty/3)*v_product.price_jod;end if;
    v_subtotal := v_subtotal + v_product.price_jod*v_qty;
  end loop;

  -- Calculate best eligible brand/product promotion for each line.
  for v_item in
    select (x->>'product_id')::uuid as product_id, sum((x->>'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) x group by (x->>'product_id')::uuid order by (x->>'product_id')::uuid
  loop
    select * into v_product from public.products where id=v_item.product_id;
    select * into v_best from public.promotions p
      where p.is_active and p.promotion_type in ('brand','product')
        and (p.starts_at is null or p.starts_at<=now()) and (p.ends_at is null or p.ends_at>=now())
        and ((p.promotion_type='product' and p.target=v_product.id::text) or
             (p.promotion_type='brand' and lower(trim(p.target))=lower(trim(coalesce(v_product.brand,'')))))
      order by case when p.discount_type='percent' then v_product.price_jod*p.discount_value/100 else p.discount_value end desc,
        case when p.promotion_type='product' then 0 else 1 end
      limit 1;
    v_line_discount := 0;
    if found then
      v_line_discount := case when v_best.discount_type='percent' then v_product.price_jod*v_best.discount_value/100 else v_best.discount_value end;
      v_line_discount := least(v_product.price_jod, greatest(0,v_line_discount));
    end if;
    v_promo_discount := v_promo_discount + round(v_line_discount,2)*v_item.quantity;
  end loop;

  -- Coupon applies to the original subtotal. It is not stacked with product/brand offers.
  if u is not null then perform pg_advisory_xact_lock(hashtextextended('zaina:user:'||u,0)); end if;
  select * into r from z_store.rules;
  first_buy := not exists(select 1 from public.orders o left join z_store.sales s on s.oid=o.id
    where o.order_status<>'cancelled' and (z_store.phone(o.phone)=z_store.phone(p_phone) or s.uid=u));
  if first_buy then extra:=round(v_subtotal*r.first_pct/100,2); end if;
  if r.bundle_pct>0 and cardinality(r.bundle)>=2 and r.bundle <@ array(select (x->>'product_id')::uuid from jsonb_array_elements(p_items) x) then
    select sum(price_jod) into bundle_value from public.products where id=any(r.bundle);
    extra:=greatest(extra,round(bundle_value*r.bundle_pct/100,2));
  end if;
  extra:=greatest(extra,trio);
  if v_coupon_clean='BIRTHDAY' and opt.birthday>0 then
    bday:=extract(year from today)::int;
    if not exists(select 1 from z_store.members where uid=u and birthday=to_char(today,'MM-DD'))
     or exists(select 1 from z_store.sales s join public.orders o on o.id=s.oid where s.uid=u and s.birthday_year=bday and o.order_status<>'cancelled')
     then raise exception 'كوبون الميلاد غير متاح اليوم';end if;
    v_coupon_discount:=round(v_subtotal*opt.birthday/100,2);
  elsif v_coupon_clean like 'REF-%' and opt.reward>0 then
    select uid into sponsor from z_store.members where ref::text=lower(substr(v_coupon_clean,5));
    if u is null or not first_buy or sponsor is null or sponsor=u or v_subtotal<=0 then raise exception 'كود الإحالة غير صالح لهذا الطلب';end if;
  elsif v_coupon_clean like 'GIFT-%' then
    gift_id:=substr(v_coupon_clean,6)::uuid;
    perform 1 from z_store.gifts where code=gift_id for update;
    if not found then raise exception 'بطاقة غير صالحة'; end if;
    select g.amount-coalesce((select sum(s.credit) from z_store.sales s join public.orders o on o.id=s.oid where s.gift=g.code and o.order_status<>'cancelled'),0) into credit_used from z_store.gifts g where g.code=gift_id;
    if credit_used<=0 then raise exception 'الرصيد منتهٍ'; end if;
  elsif v_coupon_clean='POINTS' and r.redeem>0 then
    if u is null or z_store.points(u)<r.redeem then raise exception 'رصيد النقاط غير كافٍ'; end if;
    credit_used:=floor(z_store.points(u)/r.redeem);
  elsif v_coupon_clean <> '' then
    select * into v_coupon from public.promotions p
      where p.promotion_type='coupon' and upper(p.code)=v_coupon_clean and p.is_active
        and (p.starts_at is null or p.starts_at<=now()) and (p.ends_at is null or p.ends_at>=now())
      limit 1;
    if not found then raise exception 'كود الخصم غير صالح أو منتهي الصلاحية'; end if;
    v_coupon_discount := case when v_coupon.discount_type='percent' then v_subtotal*v_coupon.discount_value/100 else v_coupon.discount_value end;
    v_coupon_discount := least(v_subtotal,greatest(0,round(v_coupon_discount,2)));
  end if;
  v_discount := greatest(v_promo_discount,v_coupon_discount);
  credit_used:=least(credit_used,greatest(0,v_subtotal-greatest(extra,v_discount)));
  if gift_id is null and credit_used>0 then
    credit_used:=floor(credit_used);
    spent_points:=credit_used*r.redeem;
    if spent_points=0 then raise exception 'الرصيد غير كافٍ'; end if;
  end if;
  v_discount:=least(v_subtotal,greatest(extra,v_discount)+credit_used);
  v_delivery := 0;
  select coalesce((value->>'delivery_fee_jod')::numeric,0) into v_delivery from public.store_settings where key='checkout';
  v_delivery := coalesce(v_delivery,0);
  waived:=first_buy and v_subtotal-v_discount>40;
  if waived then v_delivery:=0; end if;
  v_total := greatest(0,v_subtotal-v_discount)+v_delivery;

  insert into public.orders(customer_name,phone,city,area,address,payment_method,payment_status,subtotal_jod,delivery_fee_jod,total_jod,customer_note,discount_jod,coupon_code)
  values(trim(p_customer_name),trim(p_phone),coalesce(nullif(trim(p_city),''),'عمّان'),trim(p_area),trim(p_address),p_payment_method,
    case when p_payment_method='online' then 'pending' else 'unpaid' end,
    v_subtotal,v_delivery,v_total,nullif(trim(p_customer_note),''),v_discount,
    case when v_coupon_discount>v_promo_discount and v_coupon_discount>=extra then v_coupon_clean else null end)
  returning id,orders.order_number into v_order_id,v_order_number;

  -- Preserve exact per-line price after the selected promotion. If coupon wins, allocate its discount proportionally.
  for v_item in
    select (x->>'product_id')::uuid as product_id, sum((x->>'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) x group by (x->>'product_id')::uuid order by (x->>'product_id')::uuid
  loop
    select * into v_product from public.products where id=v_item.product_id and is_active=true for update;
    v_unit_price := v_product.price_jod;
    if v_discount=v_promo_discount and v_promo_discount>0 then
      select * into v_best from public.promotions p
        where p.is_active and p.promotion_type in ('brand','product')
          and (p.starts_at is null or p.starts_at<=now()) and (p.ends_at is null or p.ends_at>=now())
          and ((p.promotion_type='product' and p.target=v_product.id::text) or (p.promotion_type='brand' and lower(trim(p.target))=lower(trim(coalesce(v_product.brand,'')))))
        order by case when p.discount_type='percent' then v_product.price_jod*p.discount_value/100 else p.discount_value end desc,
          case when p.promotion_type='product' then 0 else 1 end limit 1;
      if found then
        v_line_discount := case when v_best.discount_type='percent' then v_product.price_jod*v_best.discount_value/100 else v_best.discount_value end;
        v_unit_price := greatest(0,v_product.price_jod-least(v_product.price_jod,v_line_discount));
      end if;
    elsif v_discount>0 then
      v_unit_price := greatest(0,v_product.price_jod-(v_product.price_jod*v_discount/nullif(v_subtotal,0)));
    end if;
    update public.products set stock=stock-v_item.quantity,updated_at=now() where id=v_product.id;
    insert into public.order_items(order_id,product_id,product_name,unit_price_jod,quantity,line_total_jod)
    values(v_order_id,v_product.id,v_product.name_ar,round(v_unit_price,2),v_item.quantity,round(v_unit_price,2)*v_item.quantity);
  end loop;

  insert into z_store.sales(oid,uid,earned,spent,gift,credit,cost,free)
  select v_order_id,u,floor((v_subtotal-v_discount)*r.earn),spent_points,gift_id,credit_used,
    case when count(c.pid)=count(*) then sum(c.cost*i.quantity) end,waived
    from public.order_items i left join z_store.costs c on c.pid=i.product_id where i.order_id=v_order_id;
  update z_store.sales set referrer=sponsor,referral_points=case when sponsor is null then 0 else opt.reward end,
   birthday_year=case when v_coupon_discount>v_promo_discount and v_coupon_discount>=extra then bday end where oid=v_order_id;
  delete from z_store.bags where uid=u;
  return query select v_order_id,v_order_number,v_subtotal,v_delivery,v_total,v_discount;
end;
$function$
;
