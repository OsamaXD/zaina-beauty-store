-- ZAINA BEAUTY: add Sexual Care to the category constraint.
-- This migration does NOT change any existing product rows or other tables.
begin;
alter table public.products drop constraint if exists products_category_check;
alter table public.products
  add constraint products_category_check
  check (category in (
    'skincare', 'haircare', 'supplements', 'personal', 'baby',
    'bodycare', 'makeup', 'medical', 'wellness', 'sexualcare'
  ));
commit;
