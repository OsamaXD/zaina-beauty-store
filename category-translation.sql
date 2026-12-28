alter table public.products add column if not exists subcategory_translation text;
notify pgrst, 'reload schema';
