begin;

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 2 and 70),
  phone text not null check (char_length(trim(phone)) between 7 and 20),
  line1 text not null check (char_length(trim(line1)) between 3 and 160),
  line2 text not null default '' check (char_length(line2) <= 160),
  city text not null check (char_length(trim(city)) between 2 and 80),
  state text not null check (char_length(trim(state)) between 2 and 80),
  pincode text not null check (pincode ~ '^[0-9]{6}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index addresses_user_idx on public.addresses(user_id, created_at desc);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'placed' check (status in ('placed', 'confirmed', 'cancelled')),
  payment_method text not null check (payment_method in ('cod', 'upi', 'card')),
  payment_status text not null check (payment_status in ('pending', 'paid', 'refunded')),
  payment_ref text check (payment_ref is null or char_length(payment_ref) <= 80),
  subtotal integer not null check (subtotal >= 0),
  delivery_fee integer not null default 0 check (delivery_fee >= 0),
  total integer not null check (total = subtotal + delivery_fee),
  shipping_address jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cancelled_at timestamptz
);
create index orders_user_idx on public.orders(user_id, created_at desc);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id text not null references public.products(id) on delete restrict,
  variant_id uuid references public.product_variants(id) on delete set null,
  product_name text not null,
  image text not null default '',
  size text not null,
  color text not null,
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null check (quantity between 1 and 12),
  line_total integer not null check (line_total = unit_price * quantity)
);
create index order_items_order_idx on public.order_items(order_id);

alter table public.addresses enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

create policy "Own addresses" on public.addresses for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Read own orders" on public.orders for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Read own order items" on public.order_items for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = order_id and o.user_id = (select auth.uid())
  ));

revoke all on public.addresses, public.orders, public.order_items from anon, authenticated;
grant select, insert, update, delete on public.addresses to authenticated;
grant select on public.orders, public.order_items to authenticated;

create function public.place_order(
  p_address_id uuid,
  p_payment_method text,
  p_payment_ref text default null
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

  v_total := v_subtotal + v_delivery;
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
    subtotal,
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
    v_subtotal,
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
revoke all on function public.place_order(uuid, text, text) from public, anon;
grant execute on function public.place_order(uuid, text, text) to authenticated;

create function public.cancel_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  ord public.orders;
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
end;
$$;
revoke all on function public.cancel_order(uuid) from public, anon;
grant execute on function public.cancel_order(uuid) to authenticated;

commit;
