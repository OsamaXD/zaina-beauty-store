-- Adds the Oral Care category while preserving all existing customer and product data.
ALTER TABLE public.products
  DROP CONSTRAINT products_category_check,
  ADD CONSTRAINT products_category_check
  CHECK (category IN ('skincare','haircare','supplements','personal','baby','bodycare','makeup','medical','wellness','sexualcare','oralcare'));
