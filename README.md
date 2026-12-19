# Meesho local storefront

React 19 + Vite 8 + TypeScript + Tailwind CSS v4, React Router and TanStack Query. **Supabase is connected** for authentication, catalog, checkout/orders, coupons, reviews, Reseller Mode, Seller/Supplier Portal, and Admin Console, and the frontend is hosted on **Cloudflare Pages** at https://meesho-storefront.pages.dev.

## Architecture

There is **no separate Node/Express backend**. All persistence, pricing, stock checks, privacy rules, and role-based access control run on **Supabase** (PostgreSQL + Auth + Storage + optional Edge Function), with an offline `localStorage` demo adapter for local development without env vars.

```mermaid
flowchart LR
  subgraph Client["Frontend (Cloudflare Pages SPA)"]
    UI["React 19 + Router (src/App.tsx)"]
    Store["StoreProvider (src/lib/store-context.ts)"]
    SupaAdapter["Supabase adapter (src/lib/supabase-store.tsx)"]
    DemoAdapter["Offline demo adapter (src/lib/demo-store.tsx)"]
    UI --> Store
    Store --> SupaAdapter
    Store --> DemoAdapter
  end

  subgraph Supabase["Supabase (ap-south-1)"]
    Auth["Supabase Auth (email, password, reset)"]
    PG["PostgreSQL (15 tables, RLS, security definer RPCs)"]
    Storage["Storage bucket: product-images"]
    Edge["Edge Function: razorpay-order (local, not yet deployed)"]
  end

  SupaAdapter --> Auth
  SupaAdapter --> PG
  SupaAdapter --> Storage
  SupaAdapter -.->|"when VITE_RAZORPAY_KEY_ID is set"| Edge
  Edge -.-> Razorpay["Razorpay API"]
```

### User roles & key routes

| Role | Routes | Capabilities |
| --- | --- | --- |
| **Guest** | `/`, `/product/:id`, `/cart`, `/wishlist`, `/shop/:slug` | Browse 33 active products across 8 categories, search/filter/sort, shop via reseller mini-storefronts, keep guest cart/wishlist imported on login |
| **Customer** | `/checkout`, `/orders`, `/orders/:id`, `/profile`, `/auth/reset` | Saved addresses, coupons, COD / simulated UPI & Card (or Razorpay when configured), order tracking timeline, cancellation, product reviews |
| **Reseller (Customer)** | `/reseller`, `/shop/:slug` | Toggle Reseller Mode, create a branded mini-storefront, set private margins (`base + margin = customer price`), track views/orders/profit (blocked for admins) |
| **Seller / Supplier** | `/seller` | Register supplier profile, upload product images to `product-images/sellers/<uid>/`, submit listings (`pending` until admin approves), view seller-scoped orders & base-price payouts |
| **Admin** | `/admin` | Manage orders, catalog products, coupons, approve/reject seller listings, view all **Sellers**, **Resellers**, and **Customers** (with role filters), toggle admin access (cannot create reseller shops) |

### All routes

| Path | Page / Component | Access | Purpose |
| --- | --- | --- | --- |
| `/` | `Catalog` | Public | Home storefront, 33 products, search, category/price/rating/size filters, sorting, `Discover more` |
| `/product/:id` | `ProductPage` | Public | Product gallery, description, specs, size & stock selection, reviews |
| `/cart` | `CartPage` | Public | Cart items, quantity steppers, save for later, totals |
| `/wishlist` | `WishlistPage` | Public | Saved products and quick move to cart |
| `/shop/:slug` | `ResellerShopPage` | Public | Branded reseller storefront showing customer price only (demo: `/shop/priya-styles`) |
| `/auth` | `AuthPage` | Public | Login, signup, and forgot-password request |
| `/auth/callback` | `AuthPage` | Public | Email confirmation redirect callback |
| `/auth/reset` | `ResetPasswordPage` | Recovery link | Set a new password from a Supabase reset email |
| `/profile` | `ProfilePage` | Signed-in | Edit profile details, quick links to orders/cart/wishlist/seller/admin or reseller |
| `/checkout` | `CheckoutPage` | Signed-in | Saved address selector/form, coupon code, COD / UPI / Card (or Razorpay) |
| `/orders` | `OrdersPage` | Signed-in | Order history list |
| `/orders/:id` | `OrderDetailPage` | Signed-in | Order details, tracking timeline, cancel & stock restore |
| `/reseller` | `ResellerDashboardPage` | Customer (non-admin) | Create/manage reseller shop, edit margins, share link, track views/orders/profit |
| `/seller` | `SellerPortalPage` | Signed-in | Supplier onboarding, image upload, product listings, seller-scoped orders & payouts |
| `/admin` | `AdminPage` | Admin (`is_admin`) | Orders, products, seller listing approvals, coupons, **Sellers**, **Resellers**, and **Users** |
| `*` | Not-found `Empty` | Public | Friendly 404 fallback linking back to `/` |

### Database tables (15)

- **Catalog & Reviews:** `products` (includes `seller_id`, `approval_status`, `rejection_reason`, full-text `search_document`), `product_variants` (size/color/stock), `product_reviews`.
- **Accounts & Cart:** `profiles` (`is_admin` protected via column-level grants), `cart_items`, `wishlist_items`, `guest_merges`, `addresses`.
- **Orders & Promos:** `orders`, `order_items`, `coupons` (`SAVE10`, `WELCOME100`, `FESTIVE15`).
- **Reseller Mode:** `reseller_shops`, `reseller_shop_items`, `reseller_orders`.
- **Seller / Supplier Portal:** `sellers`.

### Server-side RPC functions

Critical business logic runs inside `SECURITY DEFINER` PostgreSQL functions (`set search_path = ''`, caller derived from `auth.uid()`, `anon` execution revoked except where explicitly public):

- **Cart & Sync:** `change_cart_item`, `merge_guest_data`, `save_cart_for_later`.
- **Checkout & Coupons:** `calculate_coupon_discount`, `place_order` (server-side total calculation: `base price + reseller margin - coupon discount`, atomic stock decrement, reseller profit credit), `cancel_order` (restores stock and reverses reseller profit).
- **Reseller Mode:** `get_public_reseller_shop` (public read returning customer price only; never exposes base price, margin, or earnings), `upsert_reseller_shop`, `upsert_reseller_item` (both reject `is_admin()`), `get_my_reseller_dashboard`.
- **Seller Portal:** `seller_register_store`, `seller_get_dashboard` (seller-scoped listings, order items, and base-price payouts — no customer addresses), `seller_upsert_product` (new items start `pending` / `active = false`), `seller_delete_product`.
- **Admin (`is_admin()` guarded):** `admin_get_dashboard` (KPIs, orders, products, coupons, sellers, resellers, users), `admin_update_order_status`, `admin_upsert_product`, `admin_delete_product`, `admin_review_product` (`approved` / `rejected` with optional reason), `admin_upsert_coupon`, `admin_set_user_admin` (with self-demotion guard).

### Security boundaries

- **Row-Level Security (RLS)** is enabled on all 15 tables: users only access their own carts, wishlists, addresses, orders, seller profile, and reseller shop.
- **Unapproved seller products** stay `active = false` and are automatically hidden from shoppers and resellers by `"Read active products"` RLS until approved by an admin.
- **Admin / Reseller separation:** admins are blocked from creating or modifying reseller shops in the UI, client store adapters, RPCs, and `reseller_shops` / `reseller_shop_items` RLS policies.
- **Storage RLS:** `product-images` is publicly readable; authenticated sellers can only insert/update objects under `sellers/<auth.uid()>/`.
- **Secrets:** only `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (and optional `VITE_RAZORPAY_KEY_ID`) belong in frontend env vars. Service-role keys, SMTP credentials, and Razorpay secrets stay strictly server-side.

## Run locally

```powershell
npm install
npm run dev
```

Open http://127.0.0.1:5173/. The ignored `.env.local` configures the live backend. On a new machine, copy `.env.example` to `.env.local` and fill the project's URL and publishable key.

## Implemented features

- **Product discovery (33 products across 8 categories):** photography, prices, ratings, pagination (`Discover more`), including Beauty, Accessories, and Grocery.
- **Search / filter / sort:** text search, category, max price, rating, and size filters; price, rating, newest, and catalog-order sorting. URL parameters preserve filter state.
- **Product pages & reviews:** gallery, specs, size selection, variant stock, and customer reviews (`product_reviews`).
- **Cart & Wishlist:** separate size variants, quantity limits capped by stock, save for later, refresh persistence, and idempotent guest-to-account merge on login.
- **Checkout & Orders:** saved addresses, coupon validation, COD + simulated UPI/Card (plus optional Razorpay Edge Function), order tracking timeline, and cancellation with stock restore.
- **Reseller Mode:** mini-storefront creator (`/reseller`), private margin calculator, WhatsApp/link sharing, public storefront (`/shop/:slug`, seeded demo at `/shop/priya-styles`), profit credit & cancellation reversal.
- **Seller / Supplier Portal:** onboarding, photo upload to Supabase Storage, listing submission with admin approval workflow, seller-scoped orders and base-price payout tracking (`/seller`).
- **Admin Console:** KPIs, order status workflow, product & coupon CRUD, pending seller listing approvals, **Sellers** tab, **Resellers** tab, and **Users** tab with role filters (`All`, `Customers`, `Resellers`, `Sellers`, `Admins`) and admin promotion/demotion (`/admin`).
- **Auth:** Supabase signup, confirmation-aware login, session restoration, logout, profile editing, and forgot/reset password (`/auth/reset`).

## Connected project & migrations

- **Supabase project:** `meesho` / `hmofuzaznzimgwggesto`, organization MEESHO, Mumbai (`ap-south-1`).
- **Dashboard:** https://supabase.com/dashboard/project/hmofuzaznzimgwggesto
- **API:** https://hmofuzaznzimgwggesto.supabase.co
- **Frontend deployment:** https://meesho-storefront.pages.dev (Cloudflare Pages, build command `npm run build`, output `dist`, SPA fallback via `public/_redirects`).
- **Razorpay Edge Function:** `supabase/functions/razorpay-order/index.ts` (written locally, **not yet deployed**; requires `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET` Supabase secrets and `VITE_RAZORPAY_KEY_ID` on Cloudflare Pages to activate real payments).

Applied SQL migrations (`supabase/migrations/`):

1. `001_storefront.sql` — products, variants, profiles, cart, wishlist, indexes, profile trigger, RLS, `product-images` bucket
2. `002_account_sync.sql` — `guest_merges`, `change_cart_item`, `merge_guest_data`, `save_cart_for_later`
3. `003_checkout_orders.sql` — `addresses`, `orders`, `order_items`, `place_order`, `cancel_order`
4. `004_reviews_and_coupons.sql` — `coupons`, `product_reviews`, expanded order statuses, `calculate_coupon_discount`
5. `005_reseller_mode.sql` — `reseller_shops`, `reseller_shop_items`, `reseller_orders`, privacy RPC, profit tracking, `priya-styles` demo shop
6. `006_admin_and_catalog.sql` — `profiles.is_admin`, `is_admin()`, admin RPCs, 9 seeded products for Beauty, Accessories & Grocery
7. `007_admin_users.sql` — admin users directory & `admin_set_user_admin` with self-demotion guard
8. `008_seller_portal.sql` — `sellers` table, Storage seller upload RLS, `approval_status` workflow, seller RPCs, `admin_review_product`
9. `009_block_admin_reseller.sql` — blocks admins from `upsert_reseller_shop` and `upsert_reseller_item`
10. `010_admin_directory.sql` — enriches `admin_get_dashboard()` with `resellers`, full seller/user metadata, and RLS hardening on reseller tables

## Confirmation emails

Site URL is `https://meesho-storefront.pages.dev/`. Configured redirect URLs include:

- `http://127.0.0.1:5173/auth/callback`
- `http://localhost:5173/auth/callback`
- `https://meesho-storefront.pages.dev/auth/callback`
- `https://meesho-storefront.pages.dev/auth/reset`

The built-in Supabase sender only delivers to organization members and has restrictive rate limits. Public email signup needs custom SMTP. The user requested a free email service; Brevo setup is the remaining onboarding step. Its Free plan currently includes 300 emails/day. Once the account and sender are verified, configure Supabase Auth > Email > SMTP with:

- Host: `smtp-relay.brevo.com`
- Port: `587`
- Username: the SMTP login shown by Brevo (not necessarily the account email)
- Password: a Brevo **SMTP key**, not a Brevo API key
- Sender: the verified sender address; display name: `Meesho demo`

SMTP credentials belong in Supabase settings only. Do not place them in Vite configuration. Sending remains subject to Brevo activation and sender requirements. With a free mailbox sender, Brevo may rewrite the sending domain; an owned, authenticated domain improves deliverability.

References: [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp), [Brevo free limits](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan), [Brevo SMTP setup](https://help.brevo.com/hc/en-us/articles/7924908994450-Send-transactional-emails-using-Brevo-SMTP).

## Checks

```powershell
npm run build
npm run lint
npm run test:e2e
npm run test:db
```

Playwright uses installed Google Chrome. The seven offline regression tests run an isolated demo server on port 5175, leaving the connected app on 5173. PostgreSQL tests execute all ten migrations (`001`–`010`) and verify isolation, stock limits, forbidden writes, guest merges, checkout/coupons/cancellation, reseller privacy/profit/reversal, admin RBAC, seller portal approvals/payouts, and the admin reseller block using PGlite.

Two additional live browser tests passed against Supabase: real login, guest merge, cloud persistence, profile editing, a second browser and account isolation; and confirmation-required/error handling. Only the email-delivery response and deliberate error response were simulated. Disposable test accounts were provisioned for these checks and removed afterward. `npm run test:live` requires a fresh ignored `.supabase-test-users.local.json` fixture with two disposable confirmed users; without it, live tests skip. Never point that fixture at personal accounts, because the tests reset their cart/wishlist data.

## Reference inspection

REA observed an Access Denied response from Meesho; its evidence is recorded in `docs/reference.md`. Public server-rendered pages supplied reference layout and selected sample imagery/catalog metadata. The reconstruction is an independent local demo, not a claim of exact visual or backend equivalence. Source attribution is in `docs/asset-sources.json`; reference rasters contain origin metadata. Replace reference branding and images with authorized assets before publishing.

Phone OTP and Google OAuth are not implemented yet. Real Razorpay charges require deploying `supabase/functions/razorpay-order/index.ts` and configuring Razorpay keys.

## Hosting

- **GitHub:** https://github.com/VIGNESH-COLD/MEESHO (`main`)
- **Frontend:** https://meesho-storefront.pages.dev (Cloudflare Pages, build command `npm run build`, output `dist`, SPA fallback via `public/_redirects`). Free-tier usage limits apply.
