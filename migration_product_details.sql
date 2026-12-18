-- ZAINA BEAUTY: safe product-detail fields
-- Adds optional bilingual product information without deleting or rewriting existing product/order data.
begin;

alter table public.products
  add column if not exists description_ar text,
  add column if not exists description_en text,
  add column if not exists benefits_ar text,
  add column if not exists benefits_en text,
  add column if not exists active_ingredients_ar text,
  add column if not exists active_ingredients_en text,
  add column if not exists usage_ar text,
  add column if not exists usage_en text,
  add column if not exists warnings_ar text,
  add column if not exists warnings_en text,
  add column if not exists skin_type_ar text,
  add column if not exists skin_type_en text,
  add column if not exists size_label text,
  add column if not exists country_of_origin text,
  add column if not exists manufacturer text;

commit;
