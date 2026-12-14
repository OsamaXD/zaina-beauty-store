-- NURA: secure order cancellation with one-time stock restoration
-- Run once in Supabase Dashboard > SQL Editor as project owner.
create or replace function public.cancel_nura_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_item record;
begin
  if not coalesce(public.is_nura_admin(), false) then
    raise exception 'غير مصرح: يلزم حساب مدير NURA';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'الطلب غير موجود';
  end if;
  if v_order.order_status = 'cancelled' then
    raise exception 'الطلب ملغي مسبقاً';
  end if;
  if v_order.order_status = 'delivered' then
    raise exception 'لا يمكن إلغاء طلب تم تسليمه';
  end if;

  for v_item in
    select product_id, quantity
    from public.order_items
    where order_id = p_order_id and product_id is not null
    order by product_id
  loop
    update public.products
    set stock = stock + v_item.quantity,
        updated_at = now()
    where id = v_item.product_id;
  end loop;

  update public.orders
  set order_status = 'cancelled', updated_at = now()
  where id = p_order_id;
end;
$$;

revoke all on function public.cancel_nura_order(uuid) from public;
grant execute on function public.cancel_nura_order(uuid) to authenticated;
