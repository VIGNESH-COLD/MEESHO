import fs from "node:fs/promises";
const root = new URL("../", import.meta.url);
const home = await fs.readFile(new URL("reference-home.html", root), "utf8");
const sources = [];
async function asset(url, name) {
  const path = `public/assets/${name}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Asset ${response.status}: ${url}`);
  await fs.writeFile(
    new URL(path, root),
    Buffer.from(await response.arrayBuffer()),
  );
  sources.push({ file: path, source: url });
  return `/assets/${name}`;
}
const categories = [
  "Ethnic Wear",
  "Western Dresses",
  "Menswear",
  "Footwear",
  "Home Decor",
  "Beauty",
  "Accessories",
  "Grocery",
];
const categoryData = [];
const products = [];
for (const [index, name] of categories.entries()) {
  const position = home.indexOf(`alt="${name}"`);
  const prefix = home.slice(position - 300, position);
  const image = [...prefix.matchAll(/src="([^"]+)"/g)].at(-1)?.[1];
  const href = [...prefix.matchAll(/href="([^"]+)"/g)].at(-1)?.[1];
  categoryData.push({
    name,
    image: await asset(image, `category-${index}.webp`),
  });
  try {
    const fallback = {
      Beauty: "/lip-care-makeup/pl/67cp",
      Accessories: "/all-jewellery/pl/40m1",
      Grocery: "/dry-fruits/pl/9pb",
    };
    const html =
      index === 0
        ? await fs.readFile(new URL("reference-products.html", root), "utf8")
        : await (
            await fetch(
              `https://www.meesho.com${fallback[name] || href.replaceAll("&amp;", "&")}`,
            )
          ).text();
    const match = html.match(
      /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/,
    );
    if (!match) continue;
    const found = [];
    function walk(obj) {
      if (!obj || typeof obj !== "object") return;
      if (obj.hero_pid && obj.min_product_price && obj.images?.length) {
        found.push(obj);
        return;
      }
      for (const value of Object.values(obj)) walk(value);
    }
    walk(JSON.parse(match[1]).props.pageProps);
    for (const p of found.slice(0, index === 0 ? 8 : 4)) {
      const id = String(p.id);
      const photos = [];
      for (const [i, photo] of (
        p.product_images?.slice(0, 2) ?? [{ url: p.images[0] }]
      ).entries()) {
        photos.push(await asset(photo.url, `product-${id}-${i}.jpg`));
      }
      const clothing = index < 3;
      products.push({
        id,
        name: p.description || p.name,
        category: name,
        price: p.min_product_price,
        rating: p.catalog_reviews_summary?.average_rating || 4,
        reviews: p.catalog_reviews_summary?.review_count || 0,
        images: photos,
        sizes: clothing
          ? ["S", "M", "L", "XL", "XXL"]
          : index === 3
            ? ["6", "7", "8", "9"]
            : ["Free Size"],
        colors: ["Original"],
        stock: 12,
        material:
          p.product_attributes?.[0]?.replace(/^Fabric: /, "") ||
          "See product description",
        description: `A ${name.toLowerCase()} pick for your everyday collection. Explore the images and select your preferred option. This is a sample catalog item for the local storefront.`,
        source: `https://www.meesho.com/${p.slug}/p/${p.product_id}`,
      });
    }
    console.log(name, found.length, "reference products");
  } catch (error) {
    console.warn(name, error.message);
  }
}
await asset(
  "https://images.meesho.com/images/marketing/1787227877932.webp",
  "hero.webp",
);
await fs.writeFile(
  new URL("src/data/catalog.json", root),
  JSON.stringify({ categories: categoryData, products }, null, 2),
);
await fs.writeFile(
  new URL("docs/asset-sources.json", root),
  JSON.stringify(sources, null, 2),
);
console.log("Saved", products.length, "products");
