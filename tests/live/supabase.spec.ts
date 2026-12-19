import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import catalog from "../../src/data/catalog.json" with { type: "json" };
const file = new URL("../../.supabase-test-users.local.json", import.meta.url);
const users = fs.existsSync(file)
  ? JSON.parse(fs.readFileSync(file, "utf8"))
  : null;
test.skip(
  !users,
  "Requires disposable test users provisioned in the connected project.",
);
test.beforeEach(async () => {
  if (!users) return;
  const env = Object.fromEntries(
    fs
      .readFileSync(new URL("../../.env.local", import.meta.url), "utf8")
      .trim()
      .split(/\r?\n/)
      .map((line) => {
        const i = line.indexOf("=");
        return [line.slice(0, i), line.slice(i + 1)];
      }),
  );
  for (const user of users) {
    const client = createClient(
      env.VITE_SUPABASE_URL,
      env.VITE_SUPABASE_PUBLISHABLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { error } = await client.auth.signInWithPassword({
      email: user.email,
      password: user.password,
    });
    if (error) throw error;
    for (const table of ["cart_items", "wishlist_items"]) {
      const result = await client.from(table).delete().eq("user_id", user.id);
      if (result.error) throw result.error;
    }
    await client.auth.signOut({ scope: "local" });
  }
});

test("real Supabase login, guest merge, cloud profile/cart/wishlist, second device and account isolation", async ({
  page,
  browser,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const product = catalog.products[0];
  await page.goto(`/product/${product.id}`);
  await expect(page.locator(".detail-info h1")).toHaveText(product.name);
  await page.getByRole("button", { name: "M", exact: true }).click();
  await page.getByRole("button", { name: "Add to Cart", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Added to your cart");
  await page
    .getByRole("button", { name: "Save product to wishlist", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Save product to wishlist", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  async function login(user: (typeof users)[number]) {
    await page.goto("/auth");
    await page.getByLabel("Email address", { exact: true }).fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill(user.password);
    await page
      .locator("form")
      .last()
      .getByRole("button", { name: "Log in", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: `Hello, QA.` }),
    ).toBeVisible();
  }
  await login(users[0]);
  await page.getByLabel("City", { exact: true }).fill("Bengaluru");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Profile saved");
  await page.reload();
  await expect(page.getByLabel("City", { exact: true })).toHaveValue(
    "Bengaluru",
  );
  await page.goto("/cart");
  await expect(page.locator(".cart-row")).toHaveCount(1);
  await page
    .locator(".cart-row")
    .getByRole("button", { name: /Increase quantity/ })
    .click();
  await expect(page.getByLabel("Quantity", { exact: true })).toHaveText("2");
  await page.reload();
  await expect(page.getByLabel("Quantity", { exact: true })).toHaveText("2");
  await page.goto("/wishlist");
  await expect(page.locator(".product-card")).toHaveCount(1);
  await page.goto("/profile");
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page.locator(".hero")).toBeVisible();
  await login(users[1]);
  await page.goto("/cart");
  await expect(page.locator(".cart-row")).toHaveCount(0);
  await page.goto("/wishlist");
  await expect(page.locator(".product-card")).toHaveCount(0);
  const second = await browser.newContext();
  const device = await second.newPage();
  await device.goto("/auth");
  await device
    .getByLabel("Email address", { exact: true })
    .fill(users[0].email);
  await device.getByLabel("Password", { exact: true }).fill(users[0].password);
  await device
    .locator("form")
    .last()
    .getByRole("button", { name: "Log in", exact: true })
    .click();
  await expect(device.getByLabel("City", { exact: true })).toHaveValue(
    "Bengaluru",
  );
  await device.goto("/cart");
  await expect(device.getByLabel("Quantity", { exact: true })).toHaveText("2");
  await device.goto("/wishlist");
  await expect(device.locator(".product-card")).toHaveCount(1);
  await second.close();
  expect(errors).toEqual([]);
});

test("confirmation-required signup stays on auth, and backend errors do not claim success", async ({
  page,
}) => {
  // Only the email-delivery boundary is simulated; it sends no mail.
  await page.route("**/auth/v1/signup**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: users[0].id,
        email: "confirmation@example.com",
        aud: "authenticated",
        role: "authenticated",
        created_at: new Date().toISOString(),
        app_metadata: { provider: "email" },
        user_metadata: { name: "Confirm Shopper" },
        identities: [],
      }),
    }),
  );
  await page.goto("/auth");
  await page.getByRole("button", { name: "Sign up", exact: true }).click();
  await page.getByLabel("Full name", { exact: true }).fill("Confirm Shopper");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("confirmation@example.com");
  await page
    .getByLabel("Password", { exact: true })
    .fill("confirmation-test-123");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page.locator('.inline-note[role="status"]')).toContainText(
    "Check your email",
  );
  await expect(page).toHaveURL(/auth/);
  await page.unroute("**/auth/v1/signup**");
  await page
    .getByRole("button", { name: "Log in", exact: true })
    .first()
    .click();
  await page.getByLabel("Email address", { exact: true }).fill(users[0].email);
  await page.getByLabel("Password", { exact: true }).fill(users[0].password);
  await page
    .locator("form")
    .last()
    .getByRole("button", { name: "Log in", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "Hello, QA." })).toBeVisible();
  await page.goto(`/product/${catalog.products[0].id}`);
  await page.getByRole("button", { name: "M", exact: true }).click();
  await page.getByRole("button", { name: "Add to Cart", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Added to your cart");
  await page.goto("/cart");
  await expect(page.getByLabel("Quantity", { exact: true })).toHaveText("1");
  await page.route("**/rest/v1/rpc/change_cart_item", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        message: "Test: service temporarily unavailable",
      }),
    }),
  );
  await page
    .locator(".cart-row")
    .getByRole("button", { name: /Increase quantity/ })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "service temporarily unavailable",
  );
  await expect(page.getByLabel("Quantity", { exact: true })).toHaveText("1");
});
