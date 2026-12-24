-- Retain every inventory code used by older products and spreadsheet imports.
alter table public.products
  add constraint products_department_codes check (
    category in ('skincare','haircare','supplements','personal','baby','bodycare',
      'makeup','medical','wellness','sexualcare','oralcare','shaving','pestcontrol',
      'healthysnacks','throatcare','woundcare','lipcare','nailcare')
    or (category in ('beauty','dental','health','food','private','family')
      and subcategory is not null and char_length(btrim(subcategory)) between 1 and 80)
  );
alter table public.products drop constraint products_category_check;
alter table public.products rename constraint products_department_codes to products_category_check;
