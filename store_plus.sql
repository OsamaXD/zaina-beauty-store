create schema z_store;
revoke all on schema z_store from public,anon,authenticated;
create table z_store.rules(id boolean primary key default true check(id), first_pct numeric default 0 check(first_pct between 0 and 100),bundle_pct numeric default 0 check(bundle_pct between 0 and 100),bundle uuid[] default '{}', earn integer default 0 check(earn between 0 and 100),redeem integer default 0 check(redeem between 0 and 10000));
insert into z_store.rules default values;
create table z_store.gifts(code uuid primary key default gen_random_uuid(),amount numeric(10,2) not null check(amount>0 and amount<=10000),issued timestamptz default now());
create table z_store.logos(brand text primary key check(length(brand) between 1 and 150),url text not null check(url ~ '^https://' and length(url)<=1500));
create table z_store.costs(pid uuid primary key,cost numeric(10,2) not null check(cost>=0 and cost<1000000));
create table z_store.sales(oid uuid primary key references public.orders(id) on delete cascade,uid uuid,earned integer,spent integer,gift uuid references z_store.gifts,credit numeric, cost numeric,free boolean);
create index sales_uid on z_store.sales(uid);
create table z_store.reviews(uid uuid,pid uuid,stars int not null check(stars between 1 and 5),body text not null check(length(body)<=500),photo text check(length(photo)<=125000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$'),approved boolean default false,primary key(uid,pid));
create table z_store.visits(pid uuid primary key,n bigint default 1);
create table z_store.bags(uid uuid primary key,items jsonb,updated timestamptz default now());
create function z_store.points(u uuid) returns bigint language sql stable set search_path='' as $$
 select coalesce(sum(case when o.order_status='delivered' then s.earned else 0 end-s.spent),0) from z_store.sales s join public.orders o on s.oid=o.id where s.uid=u and o.order_status<>'cancelled'
$$;
create function z_store.phone(t text) returns text language sql immutable set search_path='' as $$
 select case when d ~ '^(00962|962|0)?7[0-9]{8}$' then '0'||right(d,9) when d ~ '^(00962|962)[0-9]{9}$' then '0'||right(d,9) else d end from (select regexp_replace(t,'[^0-9]','','g') d) x
$$;
CREATE OR REPLACE FUNCTION public.place_nura_order(p_customer_name text, p_phone text, p_city text, p_area text, p_address text, p_payment_method text, p_items jsonb, p_customer_note text DEFAULT NULL::text, p_coupon_code text DEFAULT NULL::text)
 RETURNS TABLE(order_id uuid, order_number bigint, subtotal_jod numeric, delivery_fee_jod numeric, total_jod numeric, discount_jod numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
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
  if v_coupon_clean like 'GIFT-%' then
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
  delete from z_store.bags where uid=u;
  return query select v_order_id,v_order_number,v_subtotal,v_delivery,v_total,v_discount;
end;
$function$
;
create function public.zaina_store(op text, arg jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid();
 p uuid:=(arg->>'pid')::uuid;
 g uuid;
begin
 if op='home' then
  return jsonb_build_object('logos',(select jsonb_object_agg(brand,url) from z_store.logos),'rules',(select to_jsonb(r) from z_store.rules r),'points',z_store.points(u),
  'best',(select jsonb_agg(x.product_id order by n desc) from (select i.product_id,sum(i.quantity)n from public.order_items i join public.orders o on o.id=i.order_id where o.order_status='delivered' group by i.product_id order by n desc limit 12)x),
  'orders',(select jsonb_agg(jsonb_build_object('number',o.order_number,'status',o.order_status) order by o.created_at desc) from public.orders o join z_store.sales s on s.oid=o.id where s.uid=u));
 elsif op='track' then
  return (select to_jsonb(order_status) from public.orders where id=(arg->>'id')::uuid and order_number=(arg->>'number')::bigint);
 elsif op='view' then
  if exists(select 1 from public.products where id=p and is_active) then
   insert into z_store.visits(pid) values(p) on conflict(pid) do update set n=z_store.visits.n+1;
  end if;
  return (select jsonb_agg(jsonb_build_object('stars',stars,'body',body,'photo',photo)) from (select * from z_store.reviews where pid=p and approved limit 20)q);
 end if;
 if u is null then raise exception 'سجلي الدخول أولاً'; end if;
 if op='review' then
  if not exists(select 1 from z_store.sales s join public.orders o on o.id=s.oid join public.order_items i on i.order_id=o.id where s.uid=u and o.order_status='delivered' and i.product_id=p) then raise exception 'التقييم متاح بعد تسليم طلب الحساب';end if;
  insert into z_store.reviews(uid,pid,stars,body,photo) values(u,p,(arg->>'stars')::int,arg->>'body',arg->>'photo')
   on conflict(uid,pid) do update set stars=excluded.stars,body=excluded.body,photo=excluded.photo,approved=false;
  return 'true';
 elsif op='bag' then
  delete from z_store.bags where uid=u or updated<now()-interval '30 days';
  if length(arg::text)<5000 and jsonb_array_length(arg->'items') between 1 and 40 and not exists(
   select 1 from jsonb_array_elements(arg->'items') i where (i->>'qty') is null or (i->>'qty') !~ '^[1-9][0-9]?$' or not exists(select from public.products where id::text=i->>'id')
  ) then
    insert into z_store.bags values(u,(select jsonb_agg(jsonb_build_object('id',i->>'id','qty',i->>'qty')) from jsonb_array_elements(arg->'items') i),now()) on conflict(uid) do update set items=excluded.items,updated=now();
  end if;
  return 'true';
 end if;
 if public.is_nura_admin() is not true then raise exception 'غير مصرح'; end if;
 case op
 when 'report' then
 return jsonb_build_object('costs',(select jsonb_object_agg(pid,cost) from z_store.costs),
 'views',(select jsonb_object_agg(pid,n) from z_store.visits),
 'sales',(select jsonb_object_agg(oid,cost) from z_store.sales),
 'reviews',(select jsonb_agg(to_jsonb(t)) from (select * from z_store.reviews where not approved limit 15)t),
 'bags',(select jsonb_agg(jsonb_build_object('items',items,'updated',updated)) from z_store.bags where updated between now()-interval '30 days' and now()-interval '24 hours'));
 when 'logo' then
  delete from z_store.logos where brand=arg->>'brand';
  if coalesce(arg->>'url','')<>'' then insert into z_store.logos values(arg->>'brand',arg->>'url');end if;
 when 'cost' then insert into z_store.costs values(p,(arg->>'cost')::numeric) on conflict(pid) do update set cost=excluded.cost;
 when 'approve' then update z_store.reviews set approved=true where uid=(arg->>'uid')::uuid and pid=p;
 when 'reject' then delete from z_store.reviews where uid=(arg->>'uid')::uuid and pid=p;
 when 'gift' then insert into z_store.gifts(amount) values((arg->>'amount')::numeric) returning code into g;return to_jsonb('GIFT-'||g);
 when 'rules' then
  update z_store.rules set first_pct=coalesce((arg->>'first')::numeric,0),bundle_pct=coalesce((arg->>'pct')::numeric,0),
    bundle=array(select distinct v::uuid from jsonb_array_elements_text(arg->'bundle') as t(v)),
    earn=coalesce((arg->>'earn')::integer,0),redeem=coalesce((arg->>'redeem')::integer,0);
  if exists(select 1 from z_store.rules where bundle_pct>0 and cardinality(bundle)<2) then raise exception 'اختاري منتجين على الأقل';end if;
 else raise exception 'unknown operation';
 end case;
 return 'true';
end $$;
revoke all on function public.zaina_store(text,jsonb) from public;
grant execute on function public.zaina_store(text,jsonb) to anon,authenticated;

revoke all on all tables in schema z_store from public, anon, authenticated;
revoke all on all functions in schema z_store from public, anon, authenticated;
alter table z_store.rules enable row level security;
alter table z_store.logos enable row level security;
alter table z_store.costs enable row level security;
alter table z_store.sales enable row level security;
alter table z_store.reviews enable row level security;
alter table z_store.gifts enable row level security;
alter table z_store.visits enable row level security;
alter table z_store.bags enable row level security;
