import data from "../data/catalog.json";
import { supabase } from "./supabase";
export type Variant = {
  id: string;
  size: string;
  color: string;
  stock: number;
};
export type Product = (typeof data.products)[number] & {
  variants?: Variant[];
  createdAt?: string;
};
export type CartItem = {
  productId: string;
  size: string;
  color: string;
  quantity: number;
};
export const products: Product[] = data.products;
export const categories = data.categories;
export const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
export const cartKey = (item: Pick<CartItem, "productId" | "size" | "color">) =>
  `${item.productId}:${item.size}:${item.color}`;
export const findProduct = (id: string) =>
  products.find((product) => product.id === id);
export async function getCatalog() {
  if (!supabase) return products;
  const { data: rows, error } = await supabase
    .from("products")
    .select(
      "id,name,category,description,material,price,images,rating,reviews,created_at,product_variants(id,size,color,stock)",
    )
    .eq("active", true)
    .order("created_at", { ascending: false })
    .order("id");
  if (error)
    throw new Error(`Unable to load the product catalog: ${error.message}`);
  return (rows || []).map((row) => {
    const variants = row.product_variants as Variant[];
    return {
      id: row.id,
      name: row.name,
      category: row.category,
      description: row.description,
      material: row.material,
      price: row.price,
      images: row.images,
      rating: Number(row.rating),
      reviews: row.reviews,
      sizes: [...new Set(variants.map((v) => v.size))],
      colors: [...new Set(variants.map((v) => v.color))],
      stock: Math.max(0, ...variants.map((v) => v.stock)),
      variants,
      createdAt: row.created_at,
      source: "",
    } as Product;
  });
}
export const variantStock = (product: Product, size: string, color: string) =>
  product.variants
    ? (product.variants.find((v) => v.size === size && v.color === color)
        ?.stock ?? 0)
    : product.stock;
export function filterProducts(
  items: Product[],
  query: string,
  category: string,
  maxPrice: number,
  rating: number,
  sort: string,
  size = "",
) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const result = items.filter(
    (p) =>
      words.every((word) =>
        `${p.name} ${p.category} ${p.material} ${p.id}`
          .toLowerCase()
          .includes(word),
      ) &&
      (!category || p.category === category) &&
      p.price <= maxPrice &&
      p.rating >= rating &&
      (!size || p.sizes.includes(size)),
  );
  if (sort === "price-low") result.sort((a, b) => a.price - b.price);
  if (sort === "price-high") result.sort((a, b) => b.price - a.price);
  if (sort === "rating") result.sort((a, b) => b.rating - a.rating);
  if (sort === "newest")
    result.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  return result;
}
