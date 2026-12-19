begin;

insert into public.profiles(id,name)
select id,left(coalesce(raw_user_meta_data->>'name',''),70) from auth.users
on conflict(id) do nothing;

create table public.guest_merges (
  user_id uuid not null references auth.users(id) on delete cascade,
  merge_id uuid not null,
  created_at timestamptz not null default now(),
  primary key(user_id,merge_id)
);
alter table public.guest_merges enable row level security;
create policy "Read own merge receipts" on public.guest_merges for select to authenticated using((select auth.uid())=user_id);
revoke all on public.guest_merges from anon,authenticated;
grant select on public.guest_merges to authenticated;

-- Cart writes go through validated functions. Clients cannot bypass stock checks.
revoke insert,update on public.cart_items from authenticated;
revoke update on public.wishlist_items from authenticated;
drop policy "Own wishlist" on public.wishlist_items;
create policy "Read own wishlist" on public.wishlist_items for select to authenticated using((select auth.uid())=user_id);
create policy "Delete own wishlist" on public.wishlist_items for delete to authenticated using((select auth.uid())=user_id);
create policy "Save visible products" on public.wishlist_items for insert to authenticated
with check((select auth.uid())=user_id and exists(select 1 from public.products where id=product_id and active));

create function public.change_cart_item(p_product_id text,p_size text,p_color text,p_quantity integer default null,p_delta integer default null)
returns void language plpgsql security definer set search_path=''
as $$
declare
  caller uuid := auth.uid();
  selected public.product_variants;
  current_quantity integer;
  desired integer;
begin
  if caller is null then raise exception 'Please log in again.'; end if;
  if (p_quantity is null) = (p_delta is null) then raise exception 'Specify a quantity or a change.'; end if;
  select v.* into selected from public.product_variants v
    join public.products p on p.id=v.product_id
    where v.product_id=p_product_id and v.size=p_size and v.color=p_color and p.active
    for update of v;
  if not found then raise exception 'This product option is no longer available.'; end if;
  select quantity into current_quantity from public.cart_items where user_id=caller and variant_id=selected.id;
  desired := coalesce(p_quantity,coalesce(current_quantity,0)+p_delta);
  if desired < 1 or desired > least(selected.stock,12) then
    raise exception 'Choose a quantity between 1 and % for this option.',least(selected.stock,12);
  end if;
  insert into public.cart_items(user_id,variant_id,quantity) values(caller,selected.id,desired)
    on conflict(user_id,variant_id) do update set quantity=excluded.quantity;
end; $$;
revoke all on function public.change_cart_item(text,text,text,integer,integer) from public,anon;
grant execute on function public.change_cart_item(text,text,text,integer,integer) to authenticated;

-- The receipt makes guest imports safe to retry after refresh or a lost response.
create function public.merge_guest_data(p_merge_id uuid,p_cart jsonb,p_wishlist jsonb)
returns void language plpgsql security definer set search_path=''
as $$
declare
  caller uuid := auth.uid();
  inserted integer;
  item jsonb;
  selected public.product_variants;
  existing_quantity integer;
  desired integer;
begin
  if caller is null then raise exception 'Please log in again.'; end if;
  if jsonb_typeof(p_cart) is distinct from 'array' or jsonb_typeof(p_wishlist) is distinct from 'array'
    or jsonb_array_length(p_cart)>200 or jsonb_array_length(p_wishlist)>500 then
    raise exception 'Invalid guest shopping data.';
  end if;
  insert into public.guest_merges(user_id,merge_id) values(caller,p_merge_id) on conflict do nothing;
  get diagnostics inserted = row_count;
  if inserted=0 then return; end if;
  for item in select value from jsonb_array_elements(p_cart) order by value->>'productId',value->>'size',value->>'color' loop
    if (item->>'quantity')::integer not between 1 and 12 then raise exception 'Invalid guest quantity.'; end if;
    select v.* into selected from public.product_variants v join public.products p on p.id=v.product_id
      where v.product_id=item->>'productId' and v.size=item->>'size' and v.color=item->>'color' and p.active and v.stock>0
      for update of v;
    if found then
      select quantity into existing_quantity from public.cart_items where user_id=caller and variant_id=selected.id;
      desired := least(selected.stock,12,coalesce(existing_quantity,0)+(item->>'quantity')::integer);
      perform public.change_cart_item(selected.product_id,selected.size,selected.color,desired,null);
    end if;
  end loop;
  insert into public.wishlist_items(user_id,product_id)
    select caller,p.id from jsonb_array_elements_text(p_wishlist) w(value)
      join public.products p on p.id=w.value and p.active
    on conflict(user_id,product_id) do nothing;
end; $$;
revoke all on function public.merge_guest_data(uuid,jsonb,jsonb) from public,anon;
grant execute on function public.merge_guest_data(uuid,jsonb,jsonb) to authenticated;

create function public.save_cart_for_later(p_variant_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare caller uuid := auth.uid(); product text;
begin
  if caller is null then raise exception 'Please log in again.'; end if;
  select v.product_id into product from public.cart_items c
    join public.product_variants v on v.id=c.variant_id
    join public.products p on p.id=v.product_id and p.active
    where c.user_id=caller and c.variant_id=p_variant_id for update of c;
  if not found then raise exception 'This cart item is no longer available.'; end if;
  insert into public.wishlist_items(user_id,product_id) values(caller,product) on conflict do nothing;
  delete from public.cart_items where user_id=caller and variant_id=p_variant_id;
end; $$;
revoke all on function public.save_cart_for_later(uuid) from public,anon;
grant execute on function public.save_cart_for_later(uuid) to authenticated;
commit;
