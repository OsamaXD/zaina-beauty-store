-- Add the Shaving & Hair Removal category without changing product records.
ALTER TABLE public.products
  DROP CONSTRAINT products_category_check,
  ADD CONSTRAINT products_category_check
  CHECK (category IN ('skincare','haircare','supplements','personal','baby','bodycare','makeup','medical','wellness','sexualcare','oralcare','shaving'));
