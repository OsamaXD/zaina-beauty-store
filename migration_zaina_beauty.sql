-- ZAINA BEAUTY catalog expansion
-- Safe migration: preserves existing products, orders, users and settings.
-- Run in Supabase SQL Editor before deploying the updated storefront.

begin;

-- Expand the existing category constraint first, without dropping product rows.
alter table public.products drop constraint if exists products_category_check;

-- Keep legacy wellness products, but move them into the expanded supplements category.
update public.products set category = 'supplements' where category = 'wellness';
alter table public.products
  add constraint products_category_check
  check (category in (
    'skincare', 'haircare', 'supplements', 'personal',
    'baby', 'bodycare', 'makeup', 'medical'
  ));

-- Optional subcategory field allows finer browsing without creating a table per category.
alter table public.products add column if not exists subcategory text;
create index if not exists products_active_category_subcategory_idx
  on public.products (is_active, category, subcategory);

commit;
