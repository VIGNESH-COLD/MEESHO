-- Preparation only: this migration is not applied by the local demo.
begin;

create table public.products (
  id text primary key,
  name text not null,
  category text not null,
  description text not null default '',
  material text not null default '',
  price integer not null check (price >= 0),
  images text[] not null default '{}',
  rating numeric(2,1) not null default 0 check (rating between 0 and 5),
  reviews integer not null default 0 check (reviews >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  search_document tsvector generated always as (
    to_tsvector('english', name || ' ' || category || ' ' || description)
  ) stored
);
create index products_search_idx on public.products using gin(search_document);
create index products_category_price_idx on public.products(category,price) where active;

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.products(id) on delete cascade,
  size text not null,
  color text not null default 'Original',
  stock integer not null default 0 check (stock >= 0),
  unique(product_id,size,color)
);
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '' check (char_length(name) <= 70),
  phone text not null default '' check (char_length(phone) <= 20),
  city text not null default '' check (char_length(city) <= 80),
  created_at timestamptz not null default now()
);
create table public.cart_items (
  user_id uuid not null references auth.users(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  quantity integer not null default 1 check(quantity between 1 and 12),
  primary key(user_id,variant_id)
);
create table public.wishlist_items (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id text not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,product_id)
);

alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.profiles enable row level security;
alter table public.cart_items enable row level security;
alter table public.wishlist_items enable row level security;

create policy "Read active products" on public.products for select to anon,authenticated using(active);
create policy "Read visible variants" on public.product_variants for select to anon,authenticated
  using(exists(select 1 from public.products where id=product_id and active));
create policy "Read own profile" on public.profiles for select to authenticated using((select auth.uid())=id);
create policy "Update own profile" on public.profiles for update to authenticated
  using((select auth.uid())=id) with check((select auth.uid())=id);
create policy "Own cart" on public.cart_items for all to authenticated
  using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
create policy "Own wishlist" on public.wishlist_items for all to authenticated
  using((select auth.uid())=user_id) with check((select auth.uid())=user_id);

revoke all on public.products,public.product_variants,public.profiles,public.cart_items,public.wishlist_items from anon,authenticated;
grant select on public.products,public.product_variants to anon,authenticated;
grant select on public.profiles to authenticated;
grant update(name,phone,city) on public.profiles to authenticated;
grant select,insert,update,delete on public.cart_items,public.wishlist_items to authenticated;

create function public.create_profile() returns trigger language plpgsql security definer set search_path=''
as $$ begin
  insert into public.profiles(id,name) values(new.id,left(coalesce(new.raw_user_meta_data->>'name',''),70));
  return new;
end; $$;
revoke all on function public.create_profile() from public,anon,authenticated;
create trigger create_profile_after_signup after insert on auth.users for each row execute function public.create_profile();

insert into storage.buckets(id,name,public) values('product-images','product-images',true) on conflict(id) do nothing;
create policy "Public product images" on storage.objects for select to anon,authenticated using(bucket_id='product-images');
-- Catalog and image writes deliberately require trusted administrative access.
commit;
