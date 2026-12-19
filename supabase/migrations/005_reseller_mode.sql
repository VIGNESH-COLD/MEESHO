begin;

create table public.reseller_shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid unique references auth.users(id) on delete cascade,
  shop_name text not null check (char_length(trim(shop_name)) between 2 and 70),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$'),
  bio text not null default '' check (char_length(bio) <= 200),
  is_demo boolean not null default false,
  views integer not null default 0 check (views >= 0),
  orders_count integer not null default 0 check (orders_count >= 0),
  total_profit integer not null default 0 check (total_profit >= 0),
  created_at timestamptz not null default now(),
  constraint reseller_shops_owner_or_demo check (owner_id is not null or is_demo)
);
create index reseller_shops_slug_idx on public.reseller_shops(slug);

create table public.reseller_shop_items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.reseller_shops(id) on delete cascade,
  product_id text not null references public.products(id) on delete cascade,
  margin integer not null check (margin >= 0 and margin <= 50000),
  added_at timestamptz not null default now(),
  unique(shop_id, product_id)
);
create index reseller_shop_items_shop_idx on public.reseller_shop_items(shop_id, added_at desc);

create table public.reseller_orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.reseller_shops(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  order_number text not null,
  profit integer not null check (profit >= 0),
  status text not null default 'active' check (status in ('active', 'cancelled')),
  created_at timestamptz not null default now(),
  unique(shop_id, order_id)
);
create index reseller_orders_shop_idx on public.reseller_orders(shop_id, created_at desc);

-- Strict privacy: base margins and shop earnings are NEVER directly readable by anon or other users.
alter table public.reseller_shops enable row level security;
alter table public.reseller_shop_items enable row level security;
alter table public.reseller_orders enable row level security;

create policy "Owner reads own shop" on public.reseller_shops for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy "Owner creates own shop" on public.reseller_shops for insert to authenticated
  with check ((select auth.uid()) = owner_id and not is_demo);
create policy "Owner updates own shop" on public.reseller_shops for update to authenticated
  using ((select auth.uid()) = owner_id and not is_demo)
  with check ((select auth.uid()) = owner_id and not is_demo);

create policy "Owner manages own shop items" on public.reseller_shop_items for all to authenticated
  using (exists (
    select 1 from public.reseller_shops s
    where s.id = shop_id and s.owner_id = (select auth.uid()) and not s.is_demo
  ))
  with check (exists (
    select 1 from public.reseller_shops s
    where s.id = shop_id and s.owner_id = (select auth.uid()) and not s.is_demo
  ));

create policy "Owner reads own reseller orders" on public.reseller_orders for select to authenticated
  using (exists (
    select 1 from public.reseller_shops s
    where s.id = shop_id and s.owner_id = (select auth.uid())
  ));

revoke all on public.reseller_shops, public.reseller_shop_items, public.reseller_orders from anon, authenticated;
grant select, insert, update on public.reseller_shops to authenticated;
grant select, insert, update, delete on public.reseller_shop_items to authenticated;
grant select on public.reseller_orders to authenticated;

-- Public storefront RPC: returns ONLY customer-facing price (base price + margin), NEVER base price or margin.
create function public.get_public_reseller_shop(p_slug text, p_track_view boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.reseller_shops;
  v_products jsonb;
begin
  select * into s
  from public.reseller_shops
  where slug = lower(trim(coalesce(p_slug, '')));
  if not found then
    return null;
  end if;

  if p_track_view then
    update public.reseller_shops set views = views + 1 where id = s.id;
  end if;

  select coalesce(jsonb_agg(item order by item_added desc), '[]'::jsonb)
  into v_products
  from (
    select
      rsi.added_at as item_added,
      jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'category', p.category,
        'description', p.description,
        'material', p.material,
        'price', p.price + rsi.margin,
        'images', p.images,
        'rating', p.rating,
        'reviews', p.reviews,
        'variants', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', v.id,
              'size', v.size,
              'color', v.color,
              'stock', v.stock
            )
            order by v.size
          )
          from public.product_variants v
          where v.product_id = p.id
        ), '[]'::jsonb)
      ) as item
    from public.reseller_shop_items rsi
    join public.products p on p.id = rsi.product_id and p.active
    where rsi.shop_id = s.id
  ) sub;

  return jsonb_build_object(
    'id', s.id,
    'shopName', s.shop_name,
    'slug', s.slug,
    'bio', s.bio,
    'isDemo', s.is_demo,
    'products', v_products
  );
end;
$$;
revoke all on function public.get_public_reseller_shop(text, boolean) from public;
grant execute on function public.get_public_reseller_shop(text, boolean) to anon, authenticated;

-- Create or update the signed-in user's reseller shop.
create function public.upsert_reseller_shop(p_shop_name text, p_slug text, p_bio text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  v_name text := trim(coalesce(p_shop_name, ''));
  v_slug text := lower(trim(coalesce(p_slug, '')));
  v_bio text := left(trim(coalesce(p_bio, '')), 200);
  v_shop public.reseller_shops;
begin
  if caller is null then
    raise exception 'Please log in to manage your reseller shop.';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 70 then
    raise exception 'Shop name must be between 2 and 70 characters.';
  end if;
  if v_slug !~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$' then
    raise exception 'Shop link must be 3–50 lowercase letters, numbers, or hyphens.';
  end if;
  if exists (select 1 from public.reseller_shops where slug = v_slug and owner_id is distinct from caller) then
    raise exception 'That shop link is already taken. Try another one.';
  end if;

  insert into public.reseller_shops (owner_id, shop_name, slug, bio, is_demo)
  values (caller, v_name, v_slug, v_bio, false)
  on conflict (owner_id) do update
    set shop_name = excluded.shop_name,
        slug = excluded.slug,
        bio = excluded.bio
  returning * into v_shop;

  return jsonb_build_object(
    'id', v_shop.id,
    'shopName', v_shop.shop_name,
    'slug', v_shop.slug,
    'bio', v_shop.bio,
    'views', v_shop.views,
    'ordersCount', v_shop.orders_count,
    'totalProfit', v_shop.total_profit
  );
end;
$$;
revoke all on function public.upsert_reseller_shop(text, text, text) from public, anon;
grant execute on function public.upsert_reseller_shop(text, text, text) to authenticated;

-- Add or update a product margin in the signed-in user's shop.
create function public.upsert_reseller_item(p_product_id text, p_margin integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  v_shop_id uuid;
begin
  if caller is null then
    raise exception 'Please log in to add products to your shop.';
  end if;
  if p_margin is null or p_margin < 0 or p_margin > 50000 then
    raise exception 'Enter a margin between ₹0 and ₹50,000.';
  end if;
  select id into v_shop_id from public.reseller_shops where owner_id = caller and not is_demo;
  if not found then
    raise exception 'Create your reseller shop first in the dashboard.';
  end if;
  if not exists (select 1 from public.products where id = p_product_id and active) then
    raise exception 'This product is no longer available.';
  end if;

  insert into public.reseller_shop_items (shop_id, product_id, margin)
  values (v_shop_id, p_product_id, p_margin)
  on conflict (shop_id, product_id) do update set margin = excluded.margin;
end;
$$;
revoke all on function public.upsert_reseller_item(text, integer) from public, anon;
grant execute on function public.upsert_reseller_item(text, integer) to authenticated;

-- Return full private dashboard for the signed-in reseller.
create function public.get_my_reseller_dashboard()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  s public.reseller_shops;
  v_items jsonb;
  v_orders jsonb;
begin
  if caller is null then
    return null;
  end if;
  select * into s from public.reseller_shops where owner_id = caller;
  if not found then
    return null;
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', rsi.id,
      'productId', p.id,
      'productName', p.name,
      'category', p.category,
      'image', coalesce(p.images[1], ''),
      'basePrice', p.price,
      'margin', rsi.margin,
      'customerPrice', p.price + rsi.margin,
      'addedAt', rsi.added_at
    )
    order by rsi.added_at desc
  ), '[]'::jsonb)
  into v_items
  from public.reseller_shop_items rsi
  join public.products p on p.id = rsi.product_id
  where rsi.shop_id = s.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', ro.id,
      'orderNumber', ro.order_number,
      'profit', ro.profit,
      'status', ro.status,
      'createdAt', ro.created_at
    )
    order by ro.created_at desc
  ), '[]'::jsonb)
  into v_orders
  from public.reseller_orders ro
  where ro.shop_id = s.id;

  return jsonb_build_object(
    'id', s.id,
    'shopName', s.shop_name,
    'slug', s.slug,
    'bio', s.bio,
    'views', s.views,
    'ordersCount', s.orders_count,
    'totalProfit', s.total_profit,
    'items', v_items,
    'orders', v_orders
  );
end;
$$;
revoke all on function public.get_my_reseller_dashboard() from public, anon;
grant execute on function public.get_my_reseller_dashboard() to authenticated;

-- Upgrade place_order to support reseller shop attribution, customer pricing, and automatic profit credit.
drop function if exists public.place_order(uuid, text, text, text);
create function public.place_order(
  p_address_id uuid,
  p_payment_method text,
  p_payment_ref text default null,
  p_coupon_code text default null,
  p_shop_slug text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  addr public.addresses;
  v_shop public.reseller_shops;
  v_has_shop boolean := false;
  cart_row record;
  v_subtotal integer := 0;
  v_profit integer := 0;
  v_discount integer := 0;
  v_coupon_code text := null;
  v_coupon_check jsonb;
  v_delivery integer := 0;
  v_total integer;
  v_count integer := 0;
  v_order_id uuid;
  v_order_number text;
  v_payment_status text;
  v_status text;
begin
  if caller is null then
    raise exception 'Please log in to place an order.';
  end if;
  if p_payment_method not in ('cod', 'upi', 'card') then
    raise exception 'Choose a valid payment method.';
  end if;

  select * into addr
  from public.addresses
  where id = p_address_id and user_id = caller;
  if not found then
    raise exception 'Choose a valid delivery address.';
  end if;

  if nullif(lower(trim(coalesce(p_shop_slug, ''))), '') is not null then
    select * into v_shop
    from public.reseller_shops
    where slug = lower(trim(p_shop_slug));
    if found then
      v_has_shop := true;
    end if;
  end if;

  for cart_row in
    select
      c.variant_id,
      c.quantity,
      v.product_id,
      v.size,
      v.color,
      v.stock,
      p.name as product_name,
      p.price as base_price,
      coalesce(rsi.margin, 0) as margin,
      p.images,
      p.active
    from public.cart_items c
    join public.product_variants v on v.id = c.variant_id
    join public.products p on p.id = v.product_id
    left join public.reseller_shop_items rsi
      on v_has_shop and rsi.shop_id = v_shop.id and rsi.product_id = p.id
    where c.user_id = caller
    order by c.variant_id
    for update of v, c
  loop
    if not cart_row.active then
      raise exception '"%" is no longer available.', cart_row.product_name;
    end if;
    if cart_row.quantity > cart_row.stock then
      raise exception 'Only % left in stock for "%" (%).', cart_row.stock, cart_row.product_name, cart_row.size;
    end if;
    v_subtotal := v_subtotal + ((cart_row.base_price + cart_row.margin) * cart_row.quantity);
    v_profit := v_profit + (cart_row.margin * cart_row.quantity);
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'Your cart is empty.';
  end if;

  if nullif(trim(coalesce(p_coupon_code, '')), '') is not null then
    v_coupon_check := public.calculate_coupon_discount(p_coupon_code, v_subtotal);
    if not coalesce((v_coupon_check->>'valid')::boolean, false) then
      raise exception '%', coalesce(v_coupon_check->>'message', 'Invalid coupon code.');
    end if;
    v_coupon_code := v_coupon_check->>'code';
    v_discount := (v_coupon_check->>'discount')::integer;
  end if;

  v_total := greatest(0, v_subtotal - v_discount) + v_delivery;
  v_payment_status := case when p_payment_method = 'cod' then 'pending' else 'paid' end;
  v_status := case when p_payment_method = 'cod' then 'placed' else 'confirmed' end;
  v_order_number := 'MSH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  insert into public.orders (
    order_number,
    user_id,
    status,
    payment_method,
    payment_status,
    payment_ref,
    coupon_code,
    subtotal,
    discount,
    delivery_fee,
    total,
    shipping_address
  ) values (
    v_order_number,
    caller,
    v_status,
    p_payment_method,
    v_payment_status,
    nullif(left(trim(coalesce(p_payment_ref, '')), 80), ''),
    v_coupon_code,
    v_subtotal,
    v_discount,
    v_delivery,
    v_total,
    jsonb_build_object(
      'fullName', addr.full_name,
      'phone', addr.phone,
      'line1', addr.line1,
      'line2', addr.line2,
      'city', addr.city,
      'state', addr.state,
      'pincode', addr.pincode
    )
  )
  returning id into v_order_id;

  insert into public.order_items (
    order_id,
    product_id,
    variant_id,
    product_name,
    image,
    size,
    color,
    unit_price,
    quantity,
    line_total
  )
  select
    v_order_id,
    v.product_id,
    v.id,
    p.name,
    coalesce(p.images[1], ''),
    v.size,
    v.color,
    p.price + coalesce(rsi.margin, 0),
    c.quantity,
    (p.price + coalesce(rsi.margin, 0)) * c.quantity
  from public.cart_items c
  join public.product_variants v on v.id = c.variant_id
  join public.products p on p.id = v.product_id
  left join public.reseller_shop_items rsi
    on v_has_shop and rsi.shop_id = v_shop.id and rsi.product_id = p.id
  where c.user_id = caller;

  if v_has_shop and v_profit > 0 then
    insert into public.reseller_orders (shop_id, order_id, order_number, profit, status)
    values (v_shop.id, v_order_id, v_order_number, v_profit, 'active');

    update public.reseller_shops
    set orders_count = orders_count + 1,
        total_profit = total_profit + v_profit
    where id = v_shop.id;
  end if;

  update public.product_variants v
  set stock = v.stock - c.quantity
  from public.cart_items c
  where c.user_id = caller and c.variant_id = v.id;

  delete from public.cart_items where user_id = caller;

  return jsonb_build_object('id', v_order_id, 'orderNumber', v_order_number);
end;
$$;
revoke all on function public.place_order(uuid, text, text, text, text) from public, anon;
grant execute on function public.place_order(uuid, text, text, text, text) to authenticated;

-- Upgrade cancel_order to reverse attributed reseller profit and order count.
create or replace function public.cancel_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  ord public.orders;
  ro public.reseller_orders;
begin
  if caller is null then
    raise exception 'Please log in again.';
  end if;

  select * into ord
  from public.orders
  where id = p_order_id and user_id = caller
  for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  if ord.status = 'cancelled' then
    return;
  end if;

  update public.orders
  set
    status = 'cancelled',
    payment_status = case when payment_status = 'paid' then 'refunded' else payment_status end,
    cancelled_at = now(),
    updated_at = now()
  where id = ord.id;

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
end;
$$;

-- Seed the public read-only demo showcase at /shop/priya-styles.
insert into public.reseller_shops (owner_id, shop_name, slug, bio, is_demo, views)
values (
  null,
  'Priya Styles',
  'priya-styles',
  'Curated ethnic wear, festive kurtis, and everyday favourites handpicked by Priya.',
  true,
  142
)
on conflict (slug) do nothing;

insert into public.reseller_shop_items (shop_id, product_id, margin)
select s.id, p.id, v.margin
from public.reseller_shops s
join (
  select id, row_number() over (order by rating desc, id) as rn
  from public.products
  where active
  limit 6
) p on true
join (values (1, 120), (2, 150), (3, 99), (4, 180), (5, 110), (6, 140)) as v(rn, margin)
  on v.rn = p.rn
where s.slug = 'priya-styles'
on conflict (shop_id, product_id) do nothing;

commit;
