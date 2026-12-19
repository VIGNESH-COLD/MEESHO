import { test, expect } from "@playwright/test";
import catalog from "../src/data/catalog.json" with { type: "json" };
const first = catalog.products[0];

test("mobile filtering and size controls stay usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const filters = page.getByRole("complementary", { name: "Product filters" });
  await filters
    .getByRole("radio", { name: "Ethnic Wear 8", exact: true })
    .click();
  await expect(filters.getByRole("radio", { name: "Ethnic Wear 8", exact: true })).toBeChecked();
  await expect(filters).toBeVisible();
  await filters.getByRole("button", { name: "Under ₹499" }).click();
  await expect(filters).toBeVisible();
  await expect(page).toHaveURL(/max=499/);
  await page.goto(`/product/${first.id}`);
  const sizes = await page.locator(".size-options").boundingBox();
  const actions = await page.locator(".detail-actions").boundingBox();
  expect(sizes!.y + sizes!.height).toBeLessThan(actions!.y);
  await page.getByRole("button", { name: "M", exact: true }).click();
  await page.getByRole("button", { name: "Add to Cart", exact: true }).click();
  await page.goto("/cart");
  await expect(page.locator(".cart-row")).toHaveCount(1);
  await page.screenshot({
    path: ".impeccable/review/cart-390.png",
    fullPage: true,
  });
});

test("separate demo accounts cannot see each other's saved products", async ({
  page,
}) => {
  async function signup(name: string, email: string) {
    await page.goto("/auth");
    await page.getByRole("button", { name: "Sign up", exact: true }).click();
    await page.getByLabel("Full name", { exact: true }).fill(name);
    await page.getByLabel("Email address", { exact: true }).fill(email);
    await page
      .getByLabel("Password", { exact: true })
      .fill("test-password-123");
    await page.getByRole("button", { name: "Create demo account" }).click();
    await expect(page).toHaveURL(/profile/);
  }
  await signup("First Shopper", "first@example.com");
  await page.goto("/");
  await page.locator(".product-card").first().getByRole("button").click();
  await page.goto("/profile");
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await signup("Second Shopper", "second@example.com");
  await page.screenshot({
    path: ".impeccable/review/profile-1440.png",
    fullPage: true,
  });
  await page.goto("/wishlist");
  await expect(page.locator(".product-card")).toHaveCount(0);
  await page.goto("/profile");
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await page.goto("/auth");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("first@example.com");
  await page.getByLabel("Password", { exact: true }).fill("test-password-123");
  await page
    .locator("form")
    .last()
    .getByRole("button", { name: "Log in", exact: true })
    .click();
  await expect(page).toHaveURL(/profile/);
  await page.goto("/wishlist");
  await expect(page.locator(".product-card")).toHaveCount(1);
  await page.screenshot({
    path: ".impeccable/review/wishlist-1440.png",
    fullPage: true,
  });
});

test("discovery, search, combined filters, sorting and empty results", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".product-card")).toHaveCount(12);
  while (
    await page.getByRole("button", { name: "Discover more" }).isVisible()
  ) {
    await page.getByRole("button", { name: "Discover more" }).click();
  }
  await expect(page.locator(".product-card")).toHaveCount(
    catalog.products.length,
  );
  await page.getByRole("textbox", { name: "Search products" }).fill("saree");
  await page.getByRole("textbox", { name: "Search products" }).press("Enter");
  await expect(page.locator(".catalog-heading h1")).toContainText("saree");
  const names = await page.locator(".product-name").allTextContents();
  expect(names.length).toBeGreaterThan(0);
  expect(
    names.every((name) => name.toLowerCase().includes("saree")),
  ).toBeTruthy();
  await page.goto("/?category=Ethnic%20Wear&max=499&rating=4&size=M");
  await page.getByLabel("Sort products").selectOption("price-low");
  const prices = await page.locator(".product-copy .price").allTextContents();
  const numbers = prices.map((p) => Number(p.replace(/[^\d]/g, "")));
  expect(numbers.length).toBeGreaterThan(0);
  await expect
    .poll(async () =>
      (await page.locator(".product-copy .price").allTextContents()).map((p) =>
        Number(p.replace(/[^\d]/g, "")),
      ),
    )
    .toEqual([...numbers].sort((a, b) => a - b));
  expect(numbers.every((n) => n <= 499)).toBeTruthy();
  await page.goto("/?q=does-not-exist-123");
  await expect(
    page.getByRole("heading", { name: "No finds just yet" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Explore all products" }).click();
  await expect(page.locator(".product-card")).toHaveCount(12);
});

test("details, size validation, distinct variants, quantity limits, totals and persistence", async ({
  page,
}) => {
  await page.goto(`/product/${first.id}`);
  await expect(page.locator(".detail-info h1")).toHaveText(first.name);
  await page.getByRole("button", { name: "Add to Cart", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Please select a size");
  const original = await page.locator(".gallery-main>img").getAttribute("src");
  await page.getByRole("button", { name: "View product image 2" }).click();
  expect(
    await page.locator(".gallery-main>img").getAttribute("src"),
  ).not.toEqual(original);
  await page.getByRole("button", { name: "S", exact: true }).click();
  await page.getByRole("button", { name: "Add to Cart", exact: true }).click();
  await page.getByRole("button", { name: "M", exact: true }).click();
  await page.getByRole("button", { name: "Add to Cart", exact: true }).click();
  await page
    .getByRole("link", { name: "View Cart", exact: true })
    .first()
    .click();
  await expect(page.locator(".cart-row")).toHaveCount(2);
  const row = page.locator(".cart-row").first();
  await expect(
    row.getByRole("button", { name: /Decrease quantity/ }),
  ).toBeDisabled();
  for (let i = 1; i < first.stock; i++)
    await row.getByRole("button", { name: /Increase quantity/ }).click();
  await expect(
    row.getByRole("button", { name: /Increase quantity/ }),
  ).toBeDisabled();
  await expect(row.getByLabel("Quantity", { exact: true })).toHaveText(
    String(first.stock),
  );
  const expected = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(first.price * (first.stock + 1));
  await expect(page.locator(".summary-total")).toContainText(expected);
  await page.reload();
  await expect(page.locator(".cart-row")).toHaveCount(2);
  await expect(page.locator(".summary-total")).toContainText(expected);
  await row.getByRole("button", { name: /Remove .* from cart/ }).click();
  await expect(page.locator(".cart-row")).toHaveCount(1);
});

test("wishlist persists, removal works, and cart moves to saved products", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".product-card").first().getByRole("button").click();
  await page.goto("/wishlist");
  await expect(page.locator(".product-card")).toHaveCount(1);
  await page.reload();
  await expect(page.locator(".product-card")).toHaveCount(1);
  await page.locator(".product-card").getByRole("button").click();
  await expect(
    page.getByRole("heading", { name: "Make room for your favourites" }),
  ).toBeVisible();
  await page.goto(`/product/${first.id}`);
  await page.getByRole("button", { name: "M", exact: true }).click();
  await page.getByRole("button", { name: "Add to Cart", exact: true }).click();
  await page.goto("/cart");
  await page.getByRole("button", { name: "Save for later" }).click();
  await expect(
    page.getByRole("heading", { name: "Good finds belong here" }),
  ).toBeVisible();
  await page.goto("/wishlist");
  await expect(page.locator(".product-card")).toHaveCount(1);
});

test("signup, profile editing, login validation, account isolation and guest merge", async ({
  page,
}) => {
  await page.goto(`/product/${first.id}`);
  await page.getByRole("button", { name: "M", exact: true }).click();
  await page.getByRole("button", { name: "Add to Cart", exact: true }).click();
  await page.goto("/auth");
  await page.getByRole("button", { name: "Sign up", exact: true }).click();
  await page.getByLabel("Full name", { exact: true }).fill("Demo Shopper");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("shopper@example.com");
  await page.getByLabel("Password", { exact: true }).fill("test-password-123");
  await page.getByRole("button", { name: "Create demo account" }).click();
  await expect(page).toHaveURL(/profile/);
  await page.getByLabel("City", { exact: true }).fill("Bengaluru");
  await page.getByLabel("Phone number", { exact: true }).fill("9876543210");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.reload();
  await expect(page.getByLabel("City", { exact: true })).toHaveValue(
    "Bengaluru",
  );
  await page.goto("/cart");
  await expect(page.locator(".cart-row")).toHaveCount(1);
  await page.goto("/profile");
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await page.goto("/cart");
  await expect(page.locator(".cart-row")).toHaveCount(0);
  await page.goto(`/product/${first.id}`);
  await page.getByRole("button", { name: "M", exact: true }).click();
  await page.getByRole("button", { name: "Add to Cart", exact: true }).click();
  await page.goto("/auth?next=/cart");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("shopper@example.com");
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page
    .locator("form")
    .last()
    .getByRole("button", { name: "Log in", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("incorrect");
  await page.getByLabel("Password", { exact: true }).fill("test-password-123");
  await page
    .locator("form")
    .last()
    .getByRole("button", { name: "Log in", exact: true })
    .click();
  await expect(page).toHaveURL(/cart/);
  await expect(page.locator(".cart-row")).toHaveCount(1);
  await expect(page.getByLabel("Quantity", { exact: true })).toHaveText("2");
  const state = await page.evaluate(() =>
    localStorage.getItem("meesho-demo-v1"),
  );
  expect(state).not.toContain("test-password-123");
});

test("desktop and mobile render, all images load, routes have no overflow or runtime errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await page.locator(".product-card").first().scrollIntoViewIfNeeded();
  await page.evaluate(async () => {
    await Promise.all(
      [...document.images].map((img) => img.decode().catch(() => {})),
    );
  });
  expect(
    await page
      .locator("img")
      .evaluateAll((images) =>
        images
          .filter((i) => !(i as HTMLImageElement).naturalWidth)
          .map((i) => i.getAttribute("src")),
      ),
  ).toEqual([]);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: ".impeccable/review/desktop.png",
    fullPage: true,
  });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const [route, name] of [
      ["/", "home"],
      [`/product/${first.id}`, "product"],
      ["/cart", "cart"],
      ["/wishlist", "wishlist"],
      ["/auth", "auth"],
      ["/missing", "404"],
    ]) {
      await page.goto(route);
      await expect(page.locator("body")).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        `${route} at ${width}`,
      ).toBeTruthy();
      if (route === "/" && width === 390)
        await page.screenshot({
          path: ".impeccable/review/mobile.png",
          fullPage: true,
        });
      if (name === "product" || name === "auth")
        await page.screenshot({
          path: `.impeccable/review/${name}-${width}.png`,
          fullPage: true,
        });
    }
  }
  expect(errors).toEqual([]);
});
