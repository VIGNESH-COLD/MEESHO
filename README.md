# Meesho local storefront

React + Vite + TypeScript + Tailwind CSS, React Router and TanStack Query. **Supabase is connected** for email/password authentication, products, profiles, carts and wishlists.

## Run locally

```powershell
npm install
npm run dev
```

Open http://127.0.0.1:5173/. The ignored `.env.local` configures the live backend. On a new machine, copy `.env.example` to `.env.local` and fill the project's URL and publishable key. All fonts, product and category images are served locally; product records and variant stock are read from the database.

## Implemented features

- Product discovery: 24 sample products, photography, prices, categories, ratings and load more.
- Search/filter/sort: text search, category, maximum price, rating and size filters; price, rating and catalog-order sorting. URL parameters preserve filter state and browser navigation.
- Product pages: gallery, description, specification, size selection and sample stock. Sizes are illustrative; color is the original style shown in the main image.
- Cart: add/remove, separate size variants, quantity controls capped by sample stock, totals, save for later and refresh persistence.
- Accounts: Supabase signup, confirmation-aware login, session restoration, logout, profile editing, account-specific cart/wishlist and guest-to-account merge.
- Wishlist: save, remove, revisit and refresh persistence.

Beauty, Accessories and Grocery retain reference navigation and category imagery; their sample catalogs are empty because those source listings were unavailable. Empty results always offer a return to the full catalog.

## Connected project

- Project: `meesho` / `hmofuzaznzimgwggesto`, organization MEESHO, Mumbai (`ap-south-1`). Created at a quoted $0/month; free-tier quotas apply.
- Dashboard: https://supabase.com/dashboard/project/hmofuzaznzimgwggesto
- API: https://hmofuzaznzimgwggesto.supabase.co
- 24 sample products and 100 variants seeded into PostgreSQL.
- Email confirmation stays enabled. Supabase handles passwords and sessions; the application does not save account passwords.
- Signed-in profiles, carts and wishlists persist in the database and are available on other devices. Anonymous shopping data stays in browser storage and imports atomically on login. Import receipts prevent duplicate quantities after retries.
- Existing browser-only demo accounts are not real accounts and must be registered again. Only anonymous shopping data is migrated; demo password hashes are never uploaded.

## Supabase schema and permissions

Applied files:

- `.env.example`: public project URL and publishable key placeholders.
- `src/lib/supabase.ts`: configured client, session persistence and refresh.
- `supabase/migrations/001_storefront.sql`: products, variants, profiles, cart and wishlist tables; indexes, profile trigger, row-level policies and public product-image bucket.
- `supabase/seed.sql`: sample catalog matching the local JSON.
- `supabase/migrations/002_account_sync.sql`: validated cart RPCs, atomic save-for-later, idempotent guest merge and profile backfill.

Both environment variables activate Supabase automatically. With neither variable, the separate demo provider remains available for offline UI development. A partial configuration raises an explicit error. Hosted query failures never silently fall back to sample JSON.

Row-level security protects all six public tables. Clients cannot update the catalog or write carts directly; authenticated cart functions enforce ownership and stock limits. The three authenticated `SECURITY DEFINER` RPCs are intentional: each obtains the caller from `auth.uid()`, accepts no user-ID argument, sets an empty search path and uses fully qualified relations. Supabase flags this privilege pattern for review; details are in [its function-exposure advisory](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable). Anonymous execution is revoked. Live REST tests verified cross-user reads are empty and unauthorized writes are rejected.

Keep service-role keys, SMTP credentials and other secrets out of frontend environment variables. `.env.local` contains only the project URL and publishable key and is ignored by Git.

## Confirmation emails

Site URL is `http://127.0.0.1:5173`. Exact callback URLs are configured for both `http://127.0.0.1:5173/auth/callback` and `http://localhost:5173/auth/callback`. Update these when deploying.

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

Playwright uses installed Google Chrome. The seven offline regression tests run an isolated demo server on port 5175, leaving the connected app on 5173. PostgreSQL tests execute both migrations and test isolation, stock enforcement, forbidden writes and retry-safe guest merges using PGlite.

Two additional live browser tests passed against Supabase: real login, guest merge, cloud persistence, profile editing, a second browser and account isolation; and confirmation-required/error handling. Only the email-delivery response and deliberate error response were simulated. Disposable test accounts were provisioned for these checks and removed afterward. `npm run test:live` requires a fresh ignored `.supabase-test-users.local.json` fixture with two disposable confirmed users; without it, live tests skip. Never point that fixture at personal accounts, because the tests reset their cart/wishlist data.

## Reference inspection

REA observed an Access Denied response from Meesho; its evidence is recorded in `docs/reference.md`. Public server-rendered pages supplied reference layout and selected sample imagery/catalog metadata. The reconstruction is an independent local demo, not a claim of exact visual or backend equivalence. Source attribution is in `docs/asset-sources.json`; reference rasters contain origin metadata. Replace reference branding and images with authorized assets before publishing.

Checkout, payments, orders, phone OTP and Google OAuth remain outside this six-feature build.

## Future hosting

Cloudflare Pages build command: `npm run build`; output: `dist`. `public/_redirects` provides SPA route fallback. GitHub and deployment are deferred. Free-tier usage limits still apply.
