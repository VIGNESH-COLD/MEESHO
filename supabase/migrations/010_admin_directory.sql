begin;

-- 1. Defense-in-depth: also block admins from direct table writes to reseller_shops / reseller_shop_items.
drop policy if exists "Owner creates own shop" on public.reseller_shops;
create policy "Owner creates own shop" on public.reseller_shops for insert to authenticated
  with check ((select auth.uid()) = owner_id and not is_demo and not public.is_admin());

drop policy if exists "Owner updates own shop" on public.reseller_shops;
create policy "Owner updates own shop" on public.reseller_shops for update to authenticated
  using ((select auth.uid()) = owner_id and not is_demo and not public.is_admin())
  with check ((select auth.uid()) = owner_id and not is_demo and not public.is_admin());

drop policy if exists "Owner manages own shop items" on public.reseller_shop_items;
create policy "Owner manages own shop items" on public.reseller_shop_items for all to authenticated
  using (not public.is_admin() and exists (
    select 1 from public.reseller_shops s
    where s.id = shop_id and s.owner_id = (select auth.uid()) and not s.is_demo
  ))
  with check (not public.is_admin() and exists (
    select 1 from public.reseller_shops s
    where s.id = shop_id and s.owner_id = (select auth.uid()) and not s.is_demo
  ));

-- 2. Upgrade admin_get_dashboard() with complete Seller, Reseller, and Customer directory details.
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
  v_sellers_count integer;
  v_resellers_count integer;
  v_coupons jsonb;
  v_orders jsonb;
  v_products jsonb;
  v_users jsonb;
  v_sellers jsonb;
  v_resellers jsonb;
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
  select count(*)::integer into v_sellers_count from public.sellers;
  select count(*)::integer into v_resellers_count from public.reseller_shops where not is_demo;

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
      'shopSlug', rs.slug,
      'resellerShopName', rs.shop_name,
      'resellerItemsCount', coalesce((
        select count(*)::integer from public.reseller_shop_items rsi
        where rsi.shop_id = rs.id
      ), 0),
      'resellerOrdersCount', coalesce(rs.orders_count, 0),
      'resellerTotalProfit', coalesce(rs.total_profit, 0),
      'sellerSlug', sl.slug,
      'sellerStoreName', sl.store_name,
      'createdAt', pr.created_at
    )
    order by pr.created_at desc
  ), '[]'::jsonb)
  into v_users
  from public.profiles pr
  left join auth.users u on u.id = pr.id
  left join public.reseller_shops rs on rs.owner_id = pr.id and not rs.is_demo
  left join public.sellers sl on sl.user_id = pr.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', s.id,
      'storeName', s.store_name,
      'slug', s.slug,
      'ownerName', coalesce(nullif(trim(pr.name), ''), split_part(u.email, '@', 1), 'Seller'),
      'ownerEmail', coalesce(u.email, ''),
      'businessPhone', s.business_phone,
      'pickupCity', s.pickup_city,
      'gstNumber', s.gst_number,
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
  left join auth.users u on u.id = s.user_id
  left join public.profiles pr on pr.id = s.user_id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', rs.id,
      'shopName', rs.shop_name,
      'slug', rs.slug,
      'bio', rs.bio,
      'ownerId', rs.owner_id,
      'ownerName', coalesce(nullif(trim(pr.name), ''), split_part(u.email, '@', 1), case when rs.is_demo then 'Demo Showcase' else 'Customer' end),
      'ownerEmail', coalesce(u.email, ''),
      'isDemo', rs.is_demo,
      'itemsCount', coalesce((select count(*)::integer from public.reseller_shop_items rsi where rsi.shop_id = rs.id), 0),
      'views', rs.views,
      'ordersCount', rs.orders_count,
      'totalProfit', rs.total_profit,
      'createdAt', rs.created_at
    )
    order by rs.is_demo asc, rs.total_profit desc, rs.created_at desc
  ), '[]'::jsonb)
  into v_resellers
  from public.reseller_shops rs
  left join auth.users u on u.id = rs.owner_id
  left join public.profiles pr on pr.id = rs.owner_id;

  return jsonb_build_object(
    'kpis', jsonb_build_object(
      'revenue', v_revenue,
      'orders', v_orders_count,
      'products', v_products_count,
      'pendingProducts', coalesce(v_pending_products, 0),
      'users', v_users_count,
      'sellers', coalesce(v_sellers_count, 0),
      'resellers', coalesce(v_resellers_count, 0)
    ),
    'orders', v_orders,
    'coupons', v_coupons,
    'products', v_products,
    'users', v_users,
    'sellers', v_sellers,
    'resellers', v_resellers
  );
end;
$$;
revoke all on function public.admin_get_dashboard() from public, anon;
grant execute on function public.admin_get_dashboard() to authenticated;

commit;
