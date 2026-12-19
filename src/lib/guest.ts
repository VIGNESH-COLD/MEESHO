import { cartKey, variantStock, type CartItem, type Product } from "./catalog";
export type Guest = { mergeId: string; cart: CartItem[]; wishlist: string[] };
const storageKey = "meesho-guest-v2";
export const emptyGuest = (): Guest => ({
  mergeId: crypto.randomUUID(),
  cart: [],
  wishlist: [],
});
export function readGuest(): Guest {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (
      saved &&
      typeof saved.mergeId === "string" &&
      Array.isArray(saved.cart) &&
      Array.isArray(saved.wishlist)
    ) {
      return {
        mergeId: saved.mergeId,
        cart: saved.cart.filter(
          (i: CartItem) =>
            typeof i?.productId === "string" &&
            typeof i.size === "string" &&
            typeof i.color === "string" &&
            Number.isInteger(i.quantity) &&
            i.quantity > 0 &&
            i.quantity <= 12,
        ),
        wishlist: saved.wishlist.filter(
          (id: unknown) => typeof id === "string",
        ),
      };
    }
    const old = JSON.parse(localStorage.getItem("meesho-demo-v1") || "null");
    if (old?.version === 1) {
      const guest = {
        ...emptyGuest(),
        cart: old.carts?.guest || [],
        wishlist: old.wishes?.guest || [],
      };
      localStorage.setItem(storageKey, JSON.stringify(guest));
      return guest;
    }
  } catch {
    /* Guest storage is optional. Account data remains in Supabase. */
  }
  return emptyGuest();
}
export function persistGuest(guest: Guest) {
  localStorage.setItem(storageKey, JSON.stringify(guest));
}
export function addGuestItem(
  guest: Guest,
  item: CartItem,
  products: Product[],
): Guest {
  const p = products.find((p) => p.id === item.productId);
  if (!p || !p.sizes.includes(item.size) || !p.colors.includes(item.color))
    throw new Error("Choose an available product option.");
  const stock = Math.min(12, variantStock(p, item.size, item.color));
  if (!stock) throw new Error("This option is out of stock.");
  const existing = guest.cart.find((row) => cartKey(row) === cartKey(item));
  const quantity = (existing?.quantity || 0) + item.quantity;
  if (quantity > stock)
    throw new Error(`Only ${stock} of this option can be added.`);
  return {
    ...guest,
    mergeId: crypto.randomUUID(),
    cart: existing
      ? guest.cart.map((row) =>
          cartKey(row) === cartKey(item) ? { ...row, quantity } : row,
        )
      : [...guest.cart, { ...item }],
  };
}
