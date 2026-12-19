import fs from "node:fs/promises";
const data = JSON.parse(
  await fs.readFile(new URL("../src/data/catalog.json", import.meta.url)),
);
const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;
const sql = [
  "-- Sample catalog only. Run after 001_storefront.sql when Supabase is connected.",
  "begin;",
];
for (const p of data.products) {
  sql.push(
    `insert into public.products(id,name,category,description,material,price,images,rating,reviews) values(${[p.id, p.name, p.category, p.description, p.material].map(quote).join(",")},${p.price},ARRAY[${p.images.map(quote).join(",")}],${p.rating},${p.reviews}) on conflict(id) do nothing;`,
  );
  for (const size of p.sizes)
    for (const color of p.colors)
      sql.push(
        `insert into public.product_variants(product_id,size,color,stock) values(${quote(p.id)},${quote(size)},${quote(color)},${p.stock}) on conflict(product_id,size,color) do nothing;`,
      );
}
sql.push("commit;");
await fs.writeFile(
  new URL("../supabase/seed.sql", import.meta.url),
  sql.join("\n") + "\n",
);
