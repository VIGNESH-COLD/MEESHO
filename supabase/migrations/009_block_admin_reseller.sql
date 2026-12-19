begin;

-- Admin accounts manage the store and should not create or operate reseller shops.
create or replace function public.upsert_reseller_shop(p_shop_name text, p_slug text, p_bio text default '')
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
  if public.is_admin() then
    raise exception 'Admin accounts cannot create a reseller shop.';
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

create or replace function public.upsert_reseller_item(p_product_id text, p_margin integer)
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
  if public.is_admin() then
    raise exception 'Admin accounts cannot add products to a reseller shop.';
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

commit;
