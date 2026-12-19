begin;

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
  v_users jsonb;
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
      'shopSlug', (select s.slug from public.reseller_shops s where s.owner_id = pr.id limit 1),
      'createdAt', pr.created_at
    )
    order by pr.created_at desc
  ), '[]'::jsonb)
  into v_users
  from public.profiles pr
  left join auth.users u on u.id = pr.id;

  return jsonb_build_object(
    'kpis', jsonb_build_object(
      'revenue', v_revenue,
      'orders', v_orders_count,
      'products', v_products_count,
      'users', v_users_count
    ),
    'orders', v_orders,
    'coupons', v_coupons,
    'products', v_products,
    'users', v_users
  );
end;
$$;
revoke all on function public.admin_get_dashboard() from public, anon;
grant execute on function public.admin_get_dashboard() to authenticated;

create or replace function public.admin_set_user_admin(p_user_id uuid, p_is_admin boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.';
  end if;
  if p_user_id = auth.uid() and not coalesce(p_is_admin, false) then
    raise exception 'You cannot remove your own admin access.';
  end if;
  update public.profiles
  set is_admin = coalesce(p_is_admin, false)
  where id = p_user_id;
  if not found then
    raise exception 'User not found.';
  end if;
end;
$$;
revoke all on function public.admin_set_user_admin(uuid, boolean) from public, anon;
grant execute on function public.admin_set_user_admin(uuid, boolean) to authenticated;

commit;
