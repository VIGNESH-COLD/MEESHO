begin;

-- 1. Admin role flag (column-level grants from 001 prevent clients from modifying is_admin).
alter table public.profiles
  add column if not exists is_admin boolean not null default false;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and is_admin = true
  );
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 2. Admin dashboard RPC: store KPIs, orders, coupons, and products with variants.
create or replace function public.admin_get_dashboard()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_revenue integer;
  v_orders_count integer;
  v_products_count integer;
  v_users_count integer;
  v_coupons jsonb;
  v_orders jsonb;
  v_products jsonb;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.';
  end if;

  select coalesce(sum(total), 0)::integer, count(*)::integer
  into v_revenue, v_orders_count
  from public.orders
  where status <> 'cancelled';

  select count(*)::integer into v_products_count from public.products where active;
  select count(*)::integer into v_users_count from public.profiles;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'code', c.code,
      'description', c.description,
      'discountType', c.discount_type,
      'discountValue', c.discount_value,
      'minSubtotal', c.min_subtotal,
      'maxDiscount', c.max_discount,
      'active', c.active
    )
    order by c.created_at desc
  ), '[]'::jsonb)
  into v_coupons
  from public.coupons c;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', o.id,
      'orderNumber', o.order_number,
      'status', o.status,
      'paymentMethod', o.payment_method,
      'paymentStatus', o.payment_status,
      'couponCode', o.coupon_code,
      'discount', o.discount,
      'subtotal', o.subtotal,
      'total', o.total,
      'customerName', coalesce(o.shipping_address->>'fullName', 'Customer'),
      'city', coalesce(o.shipping_address->>'city', ''),
      'itemCount', coalesce((select sum(oi.quantity)::integer from public.order_items oi where oi.order_id = o.id), 0),
      'createdAt', o.created_at
    )
    order by o.created_at desc
  ), '[]'::jsonb)
  into v_orders
  from public.orders o;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', p.id,
      'name', p.name,
      'category', p.category,
      'description', p.description,
      'material', p.material,
      'price', p.price,
      'images', p.images,
      'rating', p.rating,
      'reviews', p.reviews,
      'active', p.active,
      'variants', coalesce((
        select jsonb_agg(
          jsonb_build_object('id', v.id, 'size', v.size, 'color', v.color, 'stock', v.stock)
          order by v.size
        )
        from public.product_variants v
        where v.product_id = p.id
      ), '[]'::jsonb)
    )
    order by p.active desc, p.created_at desc, p.id
  ), '[]'::jsonb)
  into v_products
  from public.products p;

  return jsonb_build_object(
    'kpis', jsonb_build_object(
      'revenue', v_revenue,
      'orders', v_orders_count,
      'products', v_products_count,
      'users', v_users_count
    ),
    'orders', v_orders,
    'coupons', v_coupons,
    'products', v_products
  );
end;
$$;
revoke all on function public.admin_get_dashboard() from public, anon;
grant execute on function public.admin_get_dashboard() to authenticated;

-- 3. Admin order status progression (restores stock and reverses reseller profit if cancelled).
create or replace function public.admin_update_order_status(p_order_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ord public.orders;
  ro public.reseller_orders;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.';
  end if;
  if p_status not in ('placed', 'confirmed', 'shipped', 'delivered', 'cancelled') then
    raise exception 'Invalid order status.';
  end if;

  select * into ord from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  if ord.status = p_status then
    return;
  end if;

  if p_status = 'cancelled' and ord.status <> 'cancelled' then
    update public.product_variants v
    set stock = v.stock + oi.quantity
    from public.order_items oi
    where oi.order_id = ord.id and oi.variant_id = v.id;

    for ro in
      select * from public.reseller_orders where order_id = ord.id and status = 'active' for update
    loop
      update public.reseller_orders set status = 'cancelled' where id = ro.id;
      update public.reseller_shops
      set orders_count = greatest(0, orders_count - 1),
          total_profit = greatest(0, total_profit - ro.profit)
      where id = ro.shop_id;
    end loop;
  end if;

  update public.orders
  set
    status = p_status,
    payment_status = case
      when p_status = 'cancelled' and payment_status = 'paid' then 'refunded'
      when p_status = 'delivered' and payment_method = 'cod' then 'paid'
      else payment_status
    end,
    cancelled_at = case when p_status = 'cancelled' then now() else cancelled_at end,
    updated_at = now()
  where id = ord.id;
end;
$$;
revoke all on function public.admin_update_order_status(uuid, text) from public, anon;
grant execute on function public.admin_update_order_status(uuid, text) to authenticated;

-- 4. Admin product create / update & soft delete.
create or replace function public.admin_upsert_product(
  p_id text,
  p_name text,
  p_category text,
  p_description text,
  p_material text,
  p_price integer,
  p_image text,
  p_stock integer,
  p_sizes text[] default array['Free Size'],
  p_active boolean default true
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id text := coalesce(nullif(trim(p_id), ''), 'p-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  v_size text;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.';
  end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'Product name is required.';
  end if;
  if p_price < 0 or p_stock < 0 then
    raise exception 'Price and stock must be zero or higher.';
  end if;

  insert into public.products (id, name, category, description, material, price, images, rating, reviews, active)
  values (
    v_id,
    trim(p_name),
    trim(p_category),
    coalesce(trim(p_description), ''),
    coalesce(nullif(trim(p_material), ''), 'See product description'),
    p_price,
    array[coalesce(nullif(trim(p_image), ''), '/assets/category-0.webp')],
    4.3,
    0,
    coalesce(p_active, true)
  )
  on conflict (id) do update set
    name = excluded.name,
    category = excluded.category,
    description = excluded.description,
    material = excluded.material,
    price = excluded.price,
    images = excluded.images,
    active = excluded.active;

  foreach v_size in array coalesce(p_sizes, array['Free Size']) loop
    insert into public.product_variants (product_id, size, color, stock)
    values (v_id, trim(v_size), 'Original', p_stock)
    on conflict (product_id, size, color) do update set stock = excluded.stock;
  end loop;

  return v_id;
end;
$$;
revoke all on function public.admin_upsert_product(text, text, text, text, text, integer, text, integer, text[], boolean) from public, anon;
grant execute on function public.admin_upsert_product(text, text, text, text, text, integer, text, integer, text[], boolean) to authenticated;

create or replace function public.admin_delete_product(p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.';
  end if;
  update public.products set active = false where id = p_id;
end;
$$;
revoke all on function public.admin_delete_product(text) from public, anon;
grant execute on function public.admin_delete_product(text) to authenticated;

-- 5. Admin coupon management.
create or replace function public.admin_upsert_coupon(
  p_code text,
  p_description text,
  p_discount_type text,
  p_discount_value integer,
  p_min_subtotal integer default 0,
  p_max_discount integer default null,
  p_active boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
begin
  if not public.is_admin() then
    raise exception 'Admin access required.';
  end if;
  if char_length(v_code) < 3 or char_length(v_code) > 24 then
    raise exception 'Coupon code must be 3–24 characters.';
  end if;
  if p_discount_type not in ('percent', 'flat') then
    raise exception 'Discount type must be percent or flat.';
  end if;
  if p_discount_value <= 0 then
    raise exception 'Discount value must be positive.';
  end if;

  insert into public.coupons (code, description, discount_type, discount_value, min_subtotal, max_discount, active)
  values (v_code, trim(p_description), p_discount_type, p_discount_value, greatest(0, p_min_subtotal), p_max_discount, coalesce(p_active, true))
  on conflict (code) do update set
    description = excluded.description,
    discount_type = excluded.discount_type,
    discount_value = excluded.discount_value,
    min_subtotal = excluded.min_subtotal,
    max_discount = excluded.max_discount,
    active = excluded.active;
end;
$$;
revoke all on function public.admin_upsert_coupon(text, text, text, integer, integer, integer, boolean) from public, anon;
grant execute on function public.admin_upsert_coupon(text, text, text, integer, integer, integer, boolean) to authenticated;

-- 6. Populate the 3 previously empty categories (Beauty, Accessories, Grocery) with 9 sample products.
insert into public.products (id, name, category, description, material, price, images, rating, reviews, active)
values
  ('bty-1001', 'Matte Velvet Liquid Lipstick Set (Pack of 4)', 'Beauty', 'Long-wear smudge-proof matte liquid lipsticks in everyday nude and berry shades.', 'Vegan Matte Formula', 249, array['/assets/category-5.webp'], 4.3, 1842, true),
  ('bty-1002', 'Vitamin C Glow Face Serum (30ml)', 'Beauty', 'Lightweight brightening serum for daily hydration and smooth skin texture.', 'Vitamin C & Hyaluronic', 299, array['/assets/category-5.webp'], 4.4, 2610, true),
  ('bty-1003', 'Everyday Herbal Kajal & Eyeliner Combo', 'Beauty', 'Water-resistant jet black kajal and precision liquid eyeliner duo.', 'Herbal Enriched', 179, array['/assets/category-5.webp'], 4.2, 954, true),
  ('acc-2001', 'Gold-Plated Festive Jhumka Earrings', 'Accessories', 'Lightweight antique gold-plated jhumkas with pearl drops for ethnic wear.', 'Alloy & Faux Pearl', 189, array['/assets/category-6.webp'], 4.4, 3120, true),
  ('acc-2002', 'Minimalist Leatherette Tote Handbag', 'Accessories', 'Spacious everyday shoulder bag with inner zip pocket and magnetic closure.', 'PU Leatherette', 449, array['/assets/category-6.webp'], 4.2, 1480, true),
  ('acc-2003', 'UV400 Classic Round Sunglasses', 'Accessories', 'Retro metal-frame sunglasses with UV400 protection for bright days.', 'Polycarbonate & Alloy', 219, array['/assets/category-6.webp'], 4.1, 725, true),
  ('grc-3001', 'Premium Roasted California Almonds (500g)', 'Grocery', 'Crunchy lightly roasted whole almonds packed fresh in a resealable pouch.', 'Whole Almonds', 429, array['/assets/category-7.webp'], 4.5, 2240, true),
  ('grc-3002', 'Assam Strong Leaf Masala Chai (250g)', 'Grocery', 'Aromatic garden-fresh Assam tea blended with cardamom, clove, and ginger.', 'Whole Spice Tea Blend', 195, array['/assets/category-7.webp'], 4.4, 1590, true),
  ('grc-3003', 'Raw Multiflora Forest Honey (500g)', 'Grocery', 'Pure unheated multiflora honey sourced from wild forest apiaries.', 'Natural Honey', 289, array['/assets/category-7.webp'], 4.3, 1105, true)
on conflict (id) do nothing;

insert into public.product_variants (product_id, size, color, stock)
values
  ('bty-1001', 'Pack of 4', 'Original', 20),
  ('bty-1002', '30 ml', 'Original', 18),
  ('bty-1003', 'Combo', 'Original', 25),
  ('acc-2001', 'Free Size', 'Original', 30),
  ('acc-2002', 'Free Size', 'Original', 15),
  ('acc-2003', 'Free Size', 'Original', 22),
  ('grc-3001', '500 g', 'Original', 24),
  ('grc-3002', '250 g', 'Original', 30),
  ('grc-3003', '500 g', 'Original', 16)
on conflict (product_id, size, color) do nothing;

commit;
