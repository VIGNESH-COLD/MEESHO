begin;

-- 1. Sellers (third-party suppliers who list and manage their own products).
create table if not exists public.sellers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  store_name text not null check (char_length(trim(store_name)) between 2 and 70),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$'),
  business_phone text not null default '' check (char_length(business_phone) <= 20),
  pickup_city text not null default '' check (char_length(pickup_city) <= 80),
  gst_number text not null default '' check (char_length(gst_number) <= 20),
  bio text not null default '' check (char_length(bio) <= 200),
  status text not null default 'approved' check (status in ('pending', 'approved', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.sellers enable row level security;
revoke all on public.sellers from anon, authenticated;
grant select on public.sellers to authenticated;
create policy "Read own seller profile" on public.sellers
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- 2. Link products to optional seller and add admin approval workflow.
alter table public.products
  add column if not exists seller_id uuid references public.sellers(id) on delete set null,
  add column if not exists approval_status text not null default 'approved',
  add column if not exists rejection_reason text not null default '';

alter table public.products drop constraint if exists products_approval_status_check;
alter table public.products
  add constraint products_approval_status_check
  check (approval_status in ('pending', 'approved', 'rejected'));

create index if not exists products_seller_idx on public.products(seller_id) where seller_id is not null;
create index if not exists products_approval_idx on public.products(approval_status);

-- 3. Allow authenticated sellers to upload images into their own folder in product-images.
drop policy if exists "Sellers upload own product images" on storage.objects;
create policy "Sellers upload own product images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = 'sellers'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

drop policy if exists "Sellers update own product images" on storage.objects;
create policy "Sellers update own product images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = 'sellers'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = 'sellers'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

-- 4. Seller onboarding / store profile RPC.
create or replace function public.seller_register_store(
  p_store_name text,
  p_slug text,
  p_business_phone text default '',
  p_pickup_city text default '',
  p_gst_number text default '',
  p_bio text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := trim(coalesce(p_store_name, ''));
  v_slug text := lower(trim(coalesce(p_slug, '')));
  v_row public.sellers;
begin
  if v_uid is null then
    raise exception 'Please log in to register as a seller.';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 70 then
    raise exception 'Store name must be 2–70 characters.';
  end if;
  if v_slug !~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$' then
    raise exception 'Store link must be 3–50 lowercase letters, numbers, or hyphens.';
  end if;
  if exists (select 1 from public.sellers where slug = v_slug and user_id <> v_uid) then
    raise exception 'That store link is already taken. Try another one.';
  end if;

  insert into public.sellers (
    user_id, store_name, slug, business_phone, pickup_city, gst_number, bio, status
  )
  values (
    v_uid,
    v_name,
    v_slug,
    left(trim(coalesce(p_business_phone, '')), 20),
    left(trim(coalesce(p_pickup_city, '')), 80),
    upper(left(trim(coalesce(p_gst_number, '')), 20)),
    left(trim(coalesce(p_bio, '')), 200),
    'approved'
  )
  on conflict (user_id) do update set
    store_name = excluded.store_name,
    slug = excluded.slug,
    business_phone = excluded.business_phone,
    pickup_city = excluded.pickup_city,
    gst_number = excluded.gst_number,
    bio = excluded.bio,
    updated_at = now()
  returning * into v_row;

  return jsonb_build_object(
    'id', v_row.id,
    'storeName', v_row.store_name,
    'slug', v_row.slug,
    'businessPhone', v_row.business_phone,
    'pickupCity', v_row.pickup_city,
    'gstNumber', v_row.gst_number,
    'bio', v_row.bio,
    'status', v_row.status
  );
end;
$$;
revoke all on function public.seller_register_store(text, text, text, text, text, text) from public, anon;
grant execute on function public.seller_register_store(text, text, text, text, text, text) to authenticated;

-- 5. Seller dashboard RPC (store info, KPIs, own listings, and seller-scoped orders).
create or replace function public.seller_get_dashboard()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_seller public.sellers;
  v_products jsonb;
  v_orders jsonb;
  v_total_payout integer;
  v_pending_payout integer;
  v_units_sold integer;
  v_live_count integer;
  v_pending_count integer;
begin
  if v_uid is null then
    return null;
  end if;

  select * into v_seller from public.sellers where user_id = v_uid;
  if not found then
    return null;
  end if;

  select
    count(*) filter (where approval_status = 'approved' and active)::integer,
    count(*) filter (where approval_status = 'pending')::integer
  into v_live_count, v_pending_count
  from public.products
  where seller_id = v_seller.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', p.id,
      'name', p.name,
      'category', p.category,
      'description', p.description,
      'material', p.material,
      'price', p.price,
      'images', p.images,
      'active', p.active,
      'approvalStatus', p.approval_status,
      'rejectionReason', p.rejection_reason,
      'sizes', coalesce((
        select jsonb_agg(distinct v.size order by v.size)
        from public.product_variants v
        where v.product_id = p.id
      ), '[]'::jsonb),
      'stock', coalesce((
        select sum(v.stock)::integer
        from public.product_variants v
        where v.product_id = p.id
      ), 0),
      'variants', coalesce((
        select jsonb_agg(
          jsonb_build_object('id', v.id, 'size', v.size, 'color', v.color, 'stock', v.stock)
          order by v.size
        )
        from public.product_variants v
        where v.product_id = p.id
      ), '[]'::jsonb),
      'createdAt', p.created_at
    )
    order by p.created_at desc, p.id
  ), '[]'::jsonb)
  into v_products
  from public.products p
  where p.seller_id = v_seller.id;

  -- Seller earns their own base price * quantity (independent of any reseller margin).
  select
    coalesce(sum(case when o.status = 'delivered' then p.price * oi.quantity else 0 end), 0)::integer,
    coalesce(sum(case when o.status in ('placed', 'confirmed', 'shipped') then p.price * oi.quantity else 0 end), 0)::integer,
    coalesce(sum(case when o.status <> 'cancelled' then oi.quantity else 0 end), 0)::integer
  into v_total_payout, v_pending_payout, v_units_sold
  from public.order_items oi
  join public.products p on p.id = oi.product_id
  join public.orders o on o.id = oi.order_id
  where p.seller_id = v_seller.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', oi.id,
      'orderId', o.id,
      'orderNumber', o.order_number,
      'orderStatus', o.status,
      'productId', p.id,
      'productName', p.name,
      'size', oi.size,
      'quantity', oi.quantity,
      'unitPrice', p.price,
      'sellerEarning', p.price * oi.quantity,
      'city', coalesce(o.shipping_address->>'city', ''),
      'createdAt', o.created_at
    )
    order by o.created_at desc
  ), '[]'::jsonb)
  into v_orders
  from public.order_items oi
  join public.products p on p.id = oi.product_id
  join public.orders o on o.id = oi.order_id
  where p.seller_id = v_seller.id;

  return jsonb_build_object(
    'id', v_seller.id,
    'storeName', v_seller.store_name,
    'slug', v_seller.slug,
    'businessPhone', v_seller.business_phone,
    'pickupCity', v_seller.pickup_city,
    'gstNumber', v_seller.gst_number,
    'bio', v_seller.bio,
    'status', v_seller.status,
    'kpis', jsonb_build_object(
      'liveProducts', coalesce(v_live_count, 0),
      'pendingApprovals', coalesce(v_pending_count, 0),
      'unitsSold', coalesce(v_units_sold, 0),
      'pendingPayout', coalesce(v_pending_payout, 0),
      'settledPayout', coalesce(v_total_payout, 0)
    ),
    'products', v_products,
    'orders', v_orders
  );
end;
$$;
revoke all on function public.seller_get_dashboard() from public, anon;
grant execute on function public.seller_get_dashboard() to authenticated;

-- 6. Seller product create / update (new listings require admin approval before going live).
create or replace function public.seller_upsert_product(
  p_id text,
  p_name text,
  p_category text,
  p_description text,
  p_material text,
  p_price integer,
  p_image text,
  p_stock integer,
  p_sizes text[] default array['Free Size']
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_seller public.sellers;
  v_existing public.products;
  v_id text;
  v_clean_id text := nullif(trim(coalesce(p_id, '')), '');
  v_sizes text[];
  v_size text;
  v_status text;
  v_active boolean;
begin
  if v_uid is null then
    raise exception 'Please log in to list products.';
  end if;
  select * into v_seller from public.sellers where user_id = v_uid;
  if not found then
    raise exception 'Complete seller onboarding first.';
  end if;
  if v_seller.status = 'suspended' then
    raise exception 'Your seller account is currently suspended.';
  end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'Product name is required.';
  end if;
  if p_price < 1 or p_stock < 0 then
    raise exception 'Price must be at least ₹1 and stock zero or higher.';
  end if;

  if v_clean_id is not null then
    select * into v_existing from public.products where id = v_clean_id;
    if not found or v_existing.seller_id is distinct from v_seller.id then
      raise exception 'You can only edit your own listings.';
    end if;
    v_id := v_existing.id;
    -- Rejected items return to pending on resubmit; approved items stay live on edit.
    if v_existing.approval_status = 'approved' then
      v_status := 'approved';
      v_active := v_existing.active;
    else
      v_status := 'pending';
      v_active := false;
    end if;

    update public.products set
      name = trim(p_name),
      category = trim(p_category),
      description = coalesce(trim(p_description), ''),
      material = coalesce(nullif(trim(p_material), ''), 'See product description'),
      price = p_price,
      images = array[coalesce(nullif(trim(p_image), ''), '/assets/category-0.webp')],
      approval_status = v_status,
      active = v_active,
      rejection_reason = case when v_status = 'pending' then '' else rejection_reason end
    where id = v_id;
  else
    v_id := 'slr-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    v_status := 'pending';
    v_active := false;

    insert into public.products (
      id, name, category, description, material, price, images, rating, reviews,
      active, seller_id, approval_status, rejection_reason
    )
    values (
      v_id,
      trim(p_name),
      trim(p_category),
      coalesce(trim(p_description), ''),
      coalesce(nullif(trim(p_material), ''), 'See product description'),
      p_price,
      array[coalesce(nullif(trim(p_image), ''), '/assets/category-0.webp')],
      0,
      0,
      false,
      v_seller.id,
      'pending',
      ''
    );
  end if;

  select coalesce(array_agg(distinct trim(s)), array['Free Size'])
  into v_sizes
  from unnest(coalesce(p_sizes, array['Free Size'])) as s
  where char_length(trim(s)) > 0;
  if array_length(v_sizes, 1) is null then
    v_sizes := array['Free Size'];
  end if;

  foreach v_size in array v_sizes loop
    insert into public.product_variants (product_id, size, color, stock)
    values (v_id, v_size, 'Original', p_stock)
    on conflict (product_id, size, color) do update set stock = excluded.stock;
  end loop;

  return jsonb_build_object('id', v_id, 'approvalStatus', v_status, 'active', v_active);
end;
$$;
revoke all on function public.seller_upsert_product(text, text, text, text, text, integer, text, integer, text[]) from public, anon;
grant execute on function public.seller_upsert_product(text, text, text, text, text, integer, text, integer, text[]) to authenticated;

create or replace function public.seller_delete_product(p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_seller public.sellers;
  v_existing public.products;
begin
  select * into v_seller from public.sellers where user_id = v_uid;
  if not found then
    raise exception 'Seller account required.';
  end if;
  select * into v_existing from public.products where id = p_id;
  if not found or v_existing.seller_id is distinct from v_seller.id then
    raise exception 'You can only remove your own listings.';
  end if;
  update public.products set active = false where id = p_id;
end;
$$;
revoke all on function public.seller_delete_product(text) from public, anon;
grant execute on function public.seller_delete_product(text) to authenticated;

-- 7. Admin approval RPC for seller listings.
create or replace function public.admin_review_product(
  p_product_id text,
  p_decision text,
  p_reason text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected.';
  end if;
  if not exists (select 1 from public.products where id = p_product_id) then
    raise exception 'Product not found.';
  end if;

  update public.products
  set
    approval_status = p_decision,
    active = (p_decision = 'approved'),
    rejection_reason = case
      when p_decision = 'rejected' then left(trim(coalesce(p_reason, '')), 300)
      else ''
    end
  where id = p_product_id;
end;
$$;
revoke all on function public.admin_review_product(text, text, text) from public, anon;
grant execute on function public.admin_review_product(text, text, text) to authenticated;

-- 8. Upgrade admin_get_dashboard() to include seller info and approval fields.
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
  v_pending_products integer;
  v_users_count integer;
  v_coupons jsonb;
  v_orders jsonb;
  v_products jsonb;
  v_users jsonb;
  v_sellers jsonb;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.';
  end if;

  select coalesce(sum(total), 0)::integer, count(*)::integer
  into v_revenue, v_orders_count
  from public.orders
  where status <> 'cancelled';

  select
    count(*) filter (where active)::integer,
    count(*) filter (where approval_status = 'pending')::integer
  into v_products_count, v_pending_products
  from public.products;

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
      'sellerId', p.seller_id,
      'sellerName', s.store_name,
      'approvalStatus', p.approval_status,
      'rejectionReason', p.rejection_reason,
      'variants', coalesce((
        select jsonb_agg(
          jsonb_build_object('id', v.id, 'size', v.size, 'color', v.color, 'stock', v.stock)
          order by v.size
        )
        from public.product_variants v
        where v.product_id = p.id
      ), '[]'::jsonb)
    )
    order by
      case when p.approval_status = 'pending' then 0 else 1 end,
      p.active desc,
      p.created_at desc,
      p.id
  ), '[]'::jsonb)
  into v_products
  from public.products p
  left join public.sellers s on s.id = p.seller_id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', pr.id,
      'name', coalesce(nullif(trim(pr.name), ''), split_part(u.email, '@', 1), 'Shopper'),
      'email', coalesce(u.email, ''),
      'phone', pr.phone,
      'city', pr.city,
      'isAdmin', pr.is_admin,
      'orderCount', coalesce((
        select count(*)::integer from public.orders o
        where o.user_id = pr.id and o.status <> 'cancelled'
      ), 0),
      'totalSpent', coalesce((
        select sum(o.total)::integer from public.orders o
        where o.user_id = pr.id and o.status <> 'cancelled'
      ), 0),
      'shopSlug', (select rs.slug from public.reseller_shops rs where rs.owner_id = pr.id limit 1),
      'createdAt', pr.created_at
    )
    order by pr.created_at desc
  ), '[]'::jsonb)
  into v_users
  from public.profiles pr
  left join auth.users u on u.id = pr.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', s.id,
      'storeName', s.store_name,
      'slug', s.slug,
      'ownerEmail', coalesce(u.email, ''),
      'pickupCity', s.pickup_city,
      'status', s.status,
      'productCount', coalesce((select count(*)::integer from public.products p where p.seller_id = s.id), 0),
      'liveCount', coalesce((select count(*)::integer from public.products p where p.seller_id = s.id and p.approval_status = 'approved' and p.active), 0),
      'pendingCount', coalesce((select count(*)::integer from public.products p where p.seller_id = s.id and p.approval_status = 'pending'), 0),
      'totalSales', coalesce((
        select sum(p.price * oi.quantity)::integer
        from public.order_items oi
        join public.products p on p.id = oi.product_id
        join public.orders o on o.id = oi.order_id
        where p.seller_id = s.id and o.status <> 'cancelled'
      ), 0),
      'createdAt', s.created_at
    )
    order by s.created_at desc
  ), '[]'::jsonb)
  into v_sellers
  from public.sellers s
  left join auth.users u on u.id = s.user_id;

  return jsonb_build_object(
    'kpis', jsonb_build_object(
      'revenue', v_revenue,
      'orders', v_orders_count,
      'products', v_products_count,
      'pendingProducts', coalesce(v_pending_products, 0),
      'users', v_users_count
    ),
    'orders', v_orders,
    'coupons', v_coupons,
    'products', v_products,
    'users', v_users,
    'sellers', v_sellers
  );
end;
$$;
revoke all on function public.admin_get_dashboard() from public, anon;
grant execute on function public.admin_get_dashboard() to authenticated;

commit;
