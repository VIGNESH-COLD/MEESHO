import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("Postgres migrations enforce account isolation, stock limits and idempotent guest merge", async () => {
  const db = new PGlite();
  const alice = "11111111-1111-4111-8111-111111111111",
    bob = "22222222-2222-4222-8222-222222222222";
  try {
    await db.exec(`create role anon;create role authenticated;create schema auth;create schema storage;
      create table auth.users(id uuid primary key,email text default '',raw_user_meta_data jsonb default '{}');
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema public,auth,storage to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
      create table storage.buckets(id text primary key,name text,public boolean);
      create table storage.objects(id uuid primary key,bucket_id text,name text default '');alter table storage.objects enable row level security;
      create function storage.foldername(name text) returns text[] language sql immutable as $$
        select string_to_array(trim(leading '/' from coalesce(name, '')), '/');
      $$;`);
    for (const file of [
      "001_storefront.sql",
      "002_account_sync.sql",
      "003_checkout_orders.sql",
      "004_reviews_and_coupons.sql",
      "005_reseller_mode.sql",
      "006_admin_and_catalog.sql",
      "007_admin_users.sql",
      "008_seller_portal.sql",
      "009_block_admin_reseller.sql",
      "010_admin_directory.sql",
    ])
      await db.exec(
        await fs.readFile(
          new URL(`../supabase/migrations/${file}`, import.meta.url),
          "utf8",
        ),
      );
    await db.exec(
      await fs.readFile(
        new URL("../supabase/seed.sql", import.meta.url),
        "utf8",
      ),
    );
    // In live Supabase products exist before 005 runs; populate the demo showcase items after seed.sql in PGlite.
    await db.exec(`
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
    `);
    await db.query(
      "insert into auth.users(id,raw_user_meta_data) values($1,$3),($2,$3)",
      [alice, bob, JSON.stringify({ name: "Shopper" })],
    );
    const variant = (
      await db.query(
        "select id,product_id,size,color,stock from public.product_variants order by product_id,size limit 1",
      )
    ).rows[0];
    async function as(user, work, role = "authenticated") {
      return db.transaction(async (tx) => {
        await tx.exec(`set local role ${role}`);
        await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
          user || "",
        ]);
        return work(tx);
      });
    }
    const change = (tx, quantity) =>
      tx.query("select public.change_cart_item($1,$2,$3,$4,null)", [
        variant.product_id,
        variant.size,
        variant.color,
        quantity,
      ]);
    await as(alice, (tx) => change(tx, 1));
    assert.equal(
      (await as(alice, (tx) => tx.query("select * from public.cart_items")))
        .rows.length,
      1,
    );
    assert.equal(
      (await as(bob, (tx) => tx.query("select * from public.cart_items"))).rows
        .length,
      0,
    );
    assert.equal(
      (await as(bob, (tx) => tx.query("select id from public.profiles")))
        .rows[0].id,
      bob,
    );
    await assert.rejects(
      as(bob, (tx) =>
        tx.query(
          "insert into public.wishlist_items(user_id,product_id) values($1,$2)",
          [alice, variant.product_id],
        ),
      ),
      /row-level security/i,
    );
    await assert.rejects(
      as(alice, (tx) =>
        tx.query(
          "insert into public.cart_items(user_id,variant_id,quantity) values($1,$2,1)",
          [alice, variant.id],
        ),
      ),
      /permission denied/i,
    );
    await assert.rejects(
      as(alice, (tx) =>
        tx.query("update public.profiles set id=$1 where id=$2", [bob, alice]),
      ),
      /permission denied/i,
    );
    await assert.rejects(
      as(alice, (tx) => tx.query("update public.products set price=1")),
      /permission denied/i,
    );
    await assert.rejects(
      as(alice, (tx) => change(tx, variant.stock + 1)),
      /quantity/i,
    );
    await assert.rejects(
      as(null, (tx) => change(tx, 1), "anon"),
      /permission denied/i,
    );
    const receipt = "33333333-3333-4333-8333-333333333333";
    const items = JSON.stringify([
      {
        productId: variant.product_id,
        size: variant.size,
        color: variant.color,
        quantity: 2,
      },
    ]);
    const merge = (tx) =>
      tx.query("select public.merge_guest_data($1,$2,$3)", [
        receipt,
        items,
        JSON.stringify([variant.product_id]),
      ]);
    await as(alice, merge);
    await as(alice, merge);
    assert.equal(
      (
        await as(alice, (tx) =>
          tx.query("select quantity from public.cart_items"),
        )
      ).rows[0].quantity,
      3,
    );
    assert.equal(
      (await as(alice, (tx) => tx.query("select * from public.wishlist_items")))
        .rows.length,
      1,
    );
    await assert.rejects(
      as(bob, (tx) =>
        tx.query("select public.save_cart_for_later($1)", [variant.id]),
      ),
      /no longer available/i,
    );
    await as(alice, (tx) =>
      tx.query("select public.save_cart_for_later($1)", [variant.id]),
    );
    assert.equal(
      (await as(alice, (tx) => tx.query("select * from public.cart_items")))
        .rows.length,
      0,
    );
    const updated = await as(alice, (tx) =>
      tx.query(
        "update public.profiles set city='Bengaluru' where id=$1 returning city",
        [alice],
      ),
    );
    assert.equal(updated.rows[0].city, "Bengaluru");
    const anonProducts = await as(
      null,
      (tx) => tx.query("select id from public.products"),
      "anon",
    );
    assert.equal(anonProducts.rows.length, 33);

    // Checkout, addresses, orders, stock decrement, isolation and cancel/restore
    const addr = (
      await as(alice, (tx) =>
        tx.query(
          "insert into public.addresses(user_id,full_name,phone,line1,city,state,pincode,is_default) values($1,'Alice','9876543210','12 MG Road','Bengaluru','Karnataka','560001',true) returning id",
          [alice],
        ),
      )
    ).rows[0];
    assert.equal(
      (await as(bob, (tx) => tx.query("select * from public.addresses"))).rows
        .length,
      0,
    );
    await as(alice, (tx) => change(tx, 2));
    const stockBefore = (
      await db.query("select stock from public.product_variants where id=$1", [
        variant.id,
      ])
    ).rows[0].stock;
    await assert.rejects(
      as(bob, (tx) =>
        tx.query("select public.place_order($1,'cod',null)", [addr.id]),
      ),
      /delivery address/i,
    );
    await assert.rejects(
      as(alice, (tx) =>
        tx.query(
          "insert into public.orders(order_number,user_id,payment_method,payment_status,subtotal,total,shipping_address) values('MSH-BAD',$1,'cod','pending',1,1,'{}')",
          [alice],
        ),
      ),
      /permission denied/i,
    );
    const placed = (
      await as(alice, (tx) =>
        tx.query("select public.place_order($1,'upi','SIM-UPI-alice@upi') as r", [
          addr.id,
        ]),
      )
    ).rows[0].r;
    assert.ok(placed.orderNumber.startsWith("MSH-"));
    assert.equal(
      (await as(alice, (tx) => tx.query("select * from public.cart_items")))
        .rows.length,
      0,
    );
    assert.equal(
      (await as(bob, (tx) => tx.query("select * from public.orders"))).rows
        .length,
      0,
    );
    const stockAfterOrder = (
      await db.query("select stock from public.product_variants where id=$1", [
        variant.id,
      ])
    ).rows[0].stock;
    assert.equal(stockAfterOrder, stockBefore - 2);
    await assert.rejects(
      as(bob, (tx) => tx.query("select public.cancel_order($1)", [placed.id])),
      /not found/i,
    );
    await as(alice, (tx) =>
      tx.query("select public.cancel_order($1)", [placed.id]),
    );
    const cancelled = (
      await as(alice, (tx) =>
        tx.query("select status,payment_status from public.orders where id=$1", [
          placed.id,
        ]),
      )
    ).rows[0];
    assert.equal(cancelled.status, "cancelled");
    assert.equal(cancelled.payment_status, "refunded");
    const stockAfterCancel = (
      await db.query("select stock from public.product_variants where id=$1", [
        variant.id,
      ])
    ).rows[0].stock;
    assert.equal(stockAfterCancel, stockBefore);

    // Coupons and product reviews
    const couponCheck = (
      await as(null, (tx) =>
        tx.query("select public.calculate_coupon_discount('SAVE10', 1000) as r"),
      "anon",
      )
    ).rows[0].r;
    assert.equal(couponCheck.valid, true);
    assert.equal(couponCheck.discount, 100);
    await as(alice, (tx) => change(tx, 2));
    const discountedOrder = (
      await as(alice, (tx) =>
        tx.query(
          "select public.place_order($1,'cod',null,'SAVE10') as r",
          [addr.id],
        ),
      )
    ).rows[0].r;
    const savedDiscount = (
      await as(alice, (tx) =>
        tx.query("select coupon_code,discount,total,subtotal from public.orders where id=$1", [
          discountedOrder.id,
        ]),
      )
    ).rows[0];
    assert.equal(savedDiscount.coupon_code, "SAVE10");
    assert.equal(savedDiscount.total, savedDiscount.subtotal - savedDiscount.discount);
    await as(alice, (tx) =>
      tx.query("select public.cancel_order($1)", [discountedOrder.id]),
    );
    await as(alice, (tx) =>
      tx.query(
        "insert into public.product_reviews(product_id,user_id,reviewer_name,rating,title,comment) values($1,$2,'Alice',5,'Great','Really loved the fabric and fit.')",
        [variant.product_id, alice],
      ),
    );
    const anonReviews = await as(
      null,
      (tx) =>
        tx.query("select id from public.product_reviews where product_id=$1", [
          variant.product_id,
        ]),
      "anon",
    );
    assert.equal(anonReviews.rows.length, 1);
    const bobDelete = await as(bob, (tx) =>
      tx.query("delete from public.product_reviews where product_id=$1 returning id", [
        variant.product_id,
      ]),
    );
    assert.equal(bobDelete.rows.length, 0);

    // Reseller Mode privacy, public RPC, profit attribution, and cancellation reversal
    await assert.rejects(
      as(null, (tx) => tx.query("select * from public.reseller_shop_items"), "anon"),
      /permission denied/i,
    );
    const demoShop = (
      await as(null, (tx) =>
        tx.query("select public.get_public_reseller_shop('priya-styles', true) as s"),
      "anon",
      )
    ).rows[0].s;
    assert.equal(demoShop.slug, "priya-styles");
    assert.equal(demoShop.products.length, 6);
    assert.equal("margin" in demoShop.products[0], false);
    assert.equal("basePrice" in demoShop.products[0], false);
    assert.equal("totalProfit" in demoShop, false);

    await as(alice, (tx) =>
      tx.query("select public.upsert_reseller_shop('Alice Finds', 'alice-finds', 'My picks')"),
    );
    await as(alice, (tx) =>
      tx.query("select public.upsert_reseller_item($1, 150)", [variant.product_id]),
    );
    const bobReadItems = await as(bob, (tx) =>
      tx.query("select * from public.reseller_shop_items"),
    );
    assert.equal(bobReadItems.rows.length, 0);
    const basePrice = (
      await db.query("select price from public.products where id=$1", [
        variant.product_id,
      ])
    ).rows[0].price;
    const alicePublic = (
      await as(bob, (tx) =>
        tx.query("select public.get_public_reseller_shop('alice-finds', true) as s"),
      )
    ).rows[0].s;
    assert.equal(alicePublic.products[0].price, basePrice + 150);

    const bobAddr = (
      await as(bob, (tx) =>
        tx.query(
          "insert into public.addresses(user_id,full_name,phone,line1,city,state,pincode,is_default) values($1,'Bob','9876543211','44 Park St','Kolkata','WB','700016',true) returning id",
          [bob],
        ),
      )
    ).rows[0];
    await as(bob, (tx) => change(tx, 2));
    const shopOrder = (
      await as(bob, (tx) =>
        tx.query("select public.place_order($1,'cod',null,null,'alice-finds') as r", [
          bobAddr.id,
        ]),
      )
    ).rows[0].r;
    const dashAfterOrder = (
      await as(alice, (tx) =>
        tx.query("select public.get_my_reseller_dashboard() as d"),
      )
    ).rows[0].d;
    assert.equal(dashAfterOrder.ordersCount, 1);
    assert.equal(dashAfterOrder.totalProfit, 300);

    await as(bob, (tx) =>
      tx.query("select public.cancel_order($1)", [shopOrder.id]),
    );
    const dashAfterCancel = (
      await as(alice, (tx) =>
        tx.query("select public.get_my_reseller_dashboard() as d"),
      )
    ).rows[0].d;
    assert.equal(dashAfterCancel.ordersCount, 0);
    assert.equal(dashAfterCancel.totalProfit, 0);

    // Admin access control & dashboard
    await assert.rejects(
      as(bob, (tx) =>
        tx.query("update public.profiles set is_admin=true where id=$1", [bob]),
      ),
      /permission denied/i,
    );
    await assert.rejects(
      as(bob, (tx) => tx.query("select public.admin_get_dashboard()")),
      /admin access required/i,
    );
    await db.query("update public.profiles set is_admin=true where id=$1", [alice]);
    const adminDash = (
      await as(alice, (tx) => tx.query("select public.admin_get_dashboard() as d"))
    ).rows[0].d;
    assert.equal(adminDash.kpis.products, 33);
    assert.ok(adminDash.coupons.length >= 3);
    assert.equal(adminDash.users.length, 2);
    await assert.rejects(
      as(alice, (tx) =>
        tx.query("select public.admin_set_user_admin($1, false)", [alice]),
      ),
      /own admin access/i,
    );
    await as(alice, (tx) =>
      tx.query("select public.admin_set_user_admin($1, true)", [bob]),
    );
    await as(alice, (tx) =>
      tx.query("select public.admin_set_user_admin($1, false)", [bob]),
    );
    // Admin accounts cannot create or update reseller shops or add reseller items
    await assert.rejects(
      as(alice, (tx) =>
        tx.query("select public.upsert_reseller_shop('Admin Shop','admin-shop','')"),
      ),
      /admin accounts cannot create a reseller shop/i,
    );
    await assert.rejects(
      as(alice, (tx) =>
        tx.query("select public.upsert_reseller_item($1, 100)", [variant.product_id]),
      ),
      /admin accounts cannot add products to a reseller shop/i,
    );

    // Seller portal: onboarding, listing submission (pending/hidden), isolation, admin approval, orders & payout
    await as(bob, (tx) =>
      tx.query(
        "select public.seller_register_store('Kaveri Textiles','kaveri-textiles','9876543211','Surat','24ABCDE1234F1Z5','Handloom kurtis')",
      ),
    );
    await assert.rejects(
      as(alice, (tx) =>
        tx.query(
          "select public.seller_register_store('Copycat','kaveri-textiles','','','','')",
        ),
      ),
      /already taken/i,
    );
    const sellerListing = (
      await as(bob, (tx) =>
        tx.query(
          "select public.seller_upsert_product('','Handloom Cotton Kurta','Ethnic Wear','Soft breathable weave','Cotton',599,'/assets/category-0.webp',10,array['M','L']) as r",
        ),
      )
    ).rows[0].r;
    assert.equal(sellerListing.approvalStatus, "pending");
    assert.equal(sellerListing.active, false);
    // Unapproved seller listing must stay invisible to shoppers
    const visibleBeforeApproval = await as(
      null,
      (tx) => tx.query("select id from public.products where id=$1", [sellerListing.id]),
      "anon",
    );
    assert.equal(visibleBeforeApproval.rows.length, 0);
    // Non-owner cannot edit or delete Bob's seller listing
    await assert.rejects(
      as(alice, (tx) => tx.query("select public.seller_delete_product($1)", [sellerListing.id])),
      /seller account required/i,
    );
    // Non-admin cannot approve listings
    await assert.rejects(
      as(bob, (tx) =>
        tx.query("select public.admin_review_product($1,'approved','')", [sellerListing.id]),
      ),
      /admin access required/i,
    );
    // Admin sees pending listing & seller summary, rejects with reason, Bob resubmits, admin approves
    const adminBeforeReview = (
      await as(alice, (tx) => tx.query("select public.admin_get_dashboard() as d"))
    ).rows[0].d;
    assert.equal(adminBeforeReview.kpis.pendingProducts, 1);
    assert.equal(adminBeforeReview.sellers.length, 1);
    await as(alice, (tx) =>
      tx.query("select public.admin_review_product($1,'rejected','Add clearer image')", [
        sellerListing.id,
      ]),
    );
    const bobAfterReject = (
      await as(bob, (tx) => tx.query("select public.seller_get_dashboard() as d"))
    ).rows[0].d;
    assert.equal(bobAfterReject.products[0].approvalStatus, "rejected");
    assert.equal(bobAfterReject.products[0].rejectionReason, "Add clearer image");
    await as(bob, (tx) =>
      tx.query(
        "select public.seller_upsert_product($1,'Handloom Cotton Kurta','Ethnic Wear','Updated photo','Cotton',599,'/assets/category-1.webp',10,array['M','L'])",
        [sellerListing.id],
      ),
    );
    await as(alice, (tx) =>
      tx.query("select public.admin_review_product($1,'approved','')", [sellerListing.id]),
    );
    const visibleAfterApproval = await as(
      null,
      (tx) => tx.query("select id from public.products where id=$1", [sellerListing.id]),
      "anon",
    );
    assert.equal(visibleAfterApproval.rows.length, 1);
    // Alice buys Bob's approved product -> Bob sees seller order & pending payout equal to base price * qty
    await as(alice, (tx) =>
      tx.query("select public.change_cart_item($1,'M','Original',2,null)", [
        sellerListing.id,
      ]),
    );
    const sellerOrder = (
      await as(alice, (tx) =>
        tx.query("select public.place_order($1,'cod',null) as r", [addr.id]),
      )
    ).rows[0].r;
    const bobAfterOrder = (
      await as(bob, (tx) => tx.query("select public.seller_get_dashboard() as d"))
    ).rows[0].d;
    assert.equal(bobAfterOrder.kpis.unitsSold, 2);
    assert.equal(bobAfterOrder.kpis.pendingPayout, 1198);
    assert.equal(bobAfterOrder.kpis.settledPayout, 0);
    // Admin delivers order -> payout moves from pending to settled
    await as(alice, (tx) =>
      tx.query("select public.admin_update_order_status($1,'delivered')", [sellerOrder.id]),
    );
    const bobAfterDelivery = (
      await as(bob, (tx) => tx.query("select public.seller_get_dashboard() as d"))
    ).rows[0].d;
    assert.equal(bobAfterDelivery.kpis.pendingPayout, 0);
    assert.equal(bobAfterDelivery.kpis.settledPayout, 1198);

    // Admin directory returns all sellers, resellers, and customers with role metadata
    const adminDirectory = (
      await as(alice, (tx) => tx.query("select public.admin_get_dashboard() as d"))
    ).rows[0].d;
    assert.equal(adminDirectory.kpis.sellers, 1);
    assert.equal(adminDirectory.kpis.resellers, 1); // alice-finds created before Alice was promoted to admin
    assert.ok(adminDirectory.resellers.some((r) => r.slug === "alice-finds" && !r.isDemo));
    assert.ok(adminDirectory.resellers.some((r) => r.slug === "priya-styles" && r.isDemo));
    const bobUser = adminDirectory.users.find((u) => u.id === bob);
    assert.equal(bobUser.sellerSlug, "kaveri-textiles");
    assert.equal(bobUser.sellerStoreName, "Kaveri Textiles");
    // Direct insert into reseller_shops by admin must also be blocked by RLS
    await assert.rejects(
      as(alice, (tx) =>
        tx.query(
          "insert into public.reseller_shops(owner_id,shop_name,slug,is_demo) values($1,'Direct Bypass','direct-bypass',false)",
          [alice],
        ),
      ),
      /row-level security/i,
    );
  } finally {
    await db.close();
  }
});
