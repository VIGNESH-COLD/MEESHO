begin;

-- Expand order statuses to support full shipping timeline.
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders
  add constraint orders_status_check
  check (status in ('placed', 'confirmed', 'shipped', 'delivered', 'cancelled'));

-- Coupons table (public read of active coupons is not granted directly; validated via RPC).
create table public.coupons (
  code text primary key check (code = upper(code) and char_length(code) between 3 and 24),
  description text not null,
  discount_type text not null check (discount_type in ('percent', 'flat')),
  discount_value integer not null check (discount_value > 0),
  min_subtotal integer not null default 0 check (min_subtotal >= 0),
  max_discount integer check (max_discount is null or max_discount > 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.coupons enable row level security;
revoke all on public.coupons from anon, authenticated;

insert into public.coupons (code, description, discount_type, discount_value, min_subtotal, max_discount, active)
values
  ('SAVE10', '10% off orders above ₹499 (up to ₹300)', 'percent', 10, 499, 300, true),
  ('WELCOME100', 'Flat ₹100 off orders above ₹699', 'flat', 100, 699, null, true),
  ('FESTIVE15', '15% off orders above ₹999 (up to ₹500)', 'percent', 15, 999, 500, true)
on conflict (code) do nothing;

-- Track coupon code & discount on orders.
alter table public.orders drop constraint if exists orders_check;
alter table public.orders drop constraint if exists orders_total_check;
alter table public.orders
  add column if not exists coupon_code text references public.coupons(code),
  add column if not exists discount integer not null default 0 check (discount >= 0);
alter table public.orders
  add constraint orders_total_check
  check (total = greatest(0, subtotal - discount) + delivery_fee);

create function public.calculate_coupon_discount(p_code text, p_subtotal integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.coupons;
  v_code text := upper(trim(coalesce(p_code, '')));
  v_discount integer;
begin
  if v_code = '' then
    return jsonb_build_object('valid', false, 'discount', 0, 'message', 'Enter a coupon code.');
  end if;
  select * into c from public.coupons where code = v_code and active;
  if not found then
    return jsonb_build_object('valid', false, 'discount', 0, 'message', 'This coupon code is not valid.');
  end if;
  if p_subtotal < c.min_subtotal then
    return jsonb_build_object(
      'valid', false,
      'discount', 0,
      'message', format('Add ₹%s more to use %s.', c.min_subtotal - p_subtotal, c.code)
    );
  end if;
  if c.discount_type = 'percent' then
    v_discount := floor((p_subtotal * c.discount_value) / 100.0)::integer;
    if c.max_discount is not null then
      v_discount := least(v_discount, c.max_discount);
    end if;
  else
    v_discount := c.discount_value;
  end if;
  v_discount := least(v_discount, p_subtotal);
  return jsonb_build_object(
    'valid', true,
    'code', c.code,
    'discount', v_discount,
    'description', c.description,
    'message', format('%s applied — you save ₹%s.', c.code, v_discount)
  );
end;
$$;
revoke all on function public.calculate_coupon_discount(text, integer) from public;
grant execute on function public.calculate_coupon_discount(text, integer) to anon, authenticated;

-- Upgrade place_order to accept an optional coupon code and compute discounts server-side.
drop function if exists public.place_order(uuid, text, text);
create function public.place_order(
  p_address_id uuid,
  p_payment_method text,
  p_payment_ref text default null,
  p_coupon_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  addr public.addresses;
  cart_row record;
  v_subtotal integer := 0;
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

  for cart_row in
    select
      c.variant_id,
      c.quantity,
      v.product_id,
      v.size,
      v.color,
      v.stock,
      p.name as product_name,
      p.price as unit_price,
      p.images,
      p.active
    from public.cart_items c
    join public.product_variants v on v.id = c.variant_id
    join public.products p on p.id = v.product_id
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
    v_subtotal := v_subtotal + (cart_row.unit_price * cart_row.quantity);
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
    p.price,
    c.quantity,
    p.price * c.quantity
  from public.cart_items c
  join public.product_variants v on v.id = c.variant_id
  join public.products p on p.id = v.product_id
  where c.user_id = caller;

  update public.product_variants v
  set stock = v.stock - c.quantity
  from public.cart_items c
  where c.user_id = caller and c.variant_id = v.id;

  delete from public.cart_items where user_id = caller;

  return jsonb_build_object('id', v_order_id, 'orderNumber', v_order_number);
end;
$$;
revoke all on function public.place_order(uuid, text, text, text) from public, anon;
grant execute on function public.place_order(uuid, text, text, text) to authenticated;

-- Customer product reviews (one per user per product).
create table public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.products(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reviewer_name text not null check (char_length(trim(reviewer_name)) between 2 and 70),
  rating integer not null check (rating between 1 and 5),
  title text not null default '' check (char_length(title) <= 100),
  comment text not null check (char_length(trim(comment)) between 5 and 800),
  created_at timestamptz not null default now(),
  unique(product_id, user_id)
);
create index product_reviews_product_idx on public.product_reviews(product_id, created_at desc);

alter table public.product_reviews enable row level security;
create policy "Read reviews" on public.product_reviews for select to anon, authenticated using (true);
create policy "Insert own review" on public.product_reviews for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Update own review" on public.product_reviews for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Delete own review" on public.product_reviews for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.product_reviews from anon, authenticated;
grant select on public.product_reviews to anon, authenticated;
grant select, insert, update, delete on public.product_reviews to authenticated;

commit;
