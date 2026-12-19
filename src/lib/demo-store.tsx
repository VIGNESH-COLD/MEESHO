import { useState, type ReactNode } from "react";
import {
  StoreContext,
  type Address,
  type CouponResult,
  type Order,
  type Profile,
  type Review,
  type Store,
} from "./store-context";
import { cartKey, findProduct, products, type CartItem } from "./catalog";

const DEMO_COUPONS: Array<{
  code: string;
  description: string;
  type: "percent" | "flat";
  value: number;
  minSubtotal: number;
  maxDiscount?: number;
}> = [
  {
    code: "SAVE10",
    description: "10% off orders above ₹499 (up to ₹300)",
    type: "percent",
    value: 10,
    minSubtotal: 499,
    maxDiscount: 300,
  },
  {
    code: "WELCOME100",
    description: "Flat ₹100 off orders above ₹699",
    type: "flat",
    value: 100,
    minSubtotal: 699,
  },
  {
    code: "FESTIVE15",
    description: "15% off orders above ₹999 (up to ₹500)",
    type: "percent",
    value: 15,
    minSubtotal: 999,
    maxDiscount: 500,
  },
];
function evalDemoCoupon(rawCode: string, subtotal: number): CouponResult {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { valid: false, discount: 0, message: "Enter a coupon code." };
  const c = DEMO_COUPONS.find((x) => x.code === code);
  if (!c)
    return { valid: false, discount: 0, message: "This coupon code is not valid." };
  if (subtotal < c.minSubtotal)
    return {
      valid: false,
      discount: 0,
      message: `Add ₹${c.minSubtotal - subtotal} more to use ${c.code}.`,
    };
  let discount =
    c.type === "percent" ? Math.floor((subtotal * c.value) / 100) : c.value;
  if (c.maxDiscount) discount = Math.min(discount, c.maxDiscount);
  discount = Math.min(discount, subtotal);
  return {
    valid: true,
    code: c.code,
    discount,
    description: c.description,
    message: `${c.code} applied — you save ₹${discount}.`,
  };
}

type Account = Profile & { salt: string; hash: string };
type Data = {
  version: 1;
  accounts: Account[];
  currentId: string | null;
  carts: Record<string, CartItem[]>;
  wishes: Record<string, string[]>;
  addresses: Record<string, Address[]>;
  orders: Record<string, Order[]>;
  reviews: Review[];
};
const blank: Data = {
  version: 1,
  accounts: [],
  currentId: null,
  carts: {},
  wishes: {},
  addresses: {},
  orders: {},
  reviews: [],
};
function read(): Data {
  try {
    const value = JSON.parse(localStorage.getItem("meesho-demo-v1") || "null");
    if (
      value?.version === 1 &&
      Array.isArray(value.accounts) &&
      value.carts &&
      value.wishes
    )
      return {
        ...value,
        addresses: value.addresses || {},
        orders: value.orders || {},
        reviews: Array.isArray(value.reviews) ? value.reviews : [],
      };
  } catch {
    /* A new session can recover from a corrupt or unavailable store. */
  }
  return blank;
}
async function passwordHash(password: string, salt: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: new TextEncoder().encode(salt),
      iterations: 210000,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export function DemoStoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(read);
  const [notice, setNotice] = useState("");
  const [storageError, setStorageError] = useState(false);
  const profile = data.accounts.find((a) => a.id === data.currentId) || null;
  const owner = profile?.id || "guest";
  const cart = data.carts[owner] || [];
  const wishlist = data.wishes[owner] || [];
  const addresses = profile ? data.addresses[owner] || [] : [];
  const orders = profile ? data.orders[owner] || [] : [];
  function commit(change: (previous: Data) => Data) {
    setData((previous) => {
      const next = change(previous);
      try {
        localStorage.setItem("meesho-demo-v1", JSON.stringify(next));
        setStorageError(false);
      } catch {
        setStorageError(true);
      }
      return next;
    });
  }
  function toast(message: string) {
    setNotice(message);
    window.setTimeout(
      () => setNotice((current) => (current === message ? "" : current)),
      3500,
    );
  }
  function mergeSession(previous: Data, id: string): Data {
    const target = (previous.carts[id] || []).map((item) => ({ ...item }));
    for (const item of previous.carts.guest || []) {
      const existing = target.find((row) => cartKey(row) === cartKey(item));
      const stock = findProduct(item.productId)?.stock || 0;
      if (existing)
        existing.quantity = Math.min(stock, existing.quantity + item.quantity);
      else target.push({ ...item, quantity: Math.min(stock, item.quantity) });
    }
    return {
      ...previous,
      currentId: id,
      carts: { ...previous.carts, [id]: target, guest: [] },
      wishes: {
        ...previous.wishes,
        [id]: [
          ...new Set([
            ...(previous.wishes[id] || []),
            ...(previous.wishes.guest || []),
          ]),
        ],
        guest: [],
      },
    };
  }
  const value: Store = {
    backend: "demo",
    products,
    loading: false,
    pending: false,
    error: "",
    reload() {},
    clearError() {},
    profile,
    cart,
    wishlist,
    addresses,
    orders,
    notice,
    storageError,
    toast,
    add(item) {
      const p = findProduct(item.productId);
      if (!p || !p.sizes.includes(item.size) || !p.colors.includes(item.color))
        return;
      commit((previous) => {
        const rows = [...(previous.carts[owner] || [])];
        const existing = rows.find((row) => cartKey(row) === cartKey(item));
        if (existing)
          rows[rows.indexOf(existing)] = {
            ...existing,
            quantity: Math.min(p.stock, existing.quantity + item.quantity),
          };
        else rows.push({ ...item, quantity: Math.min(p.stock, item.quantity) });
        return { ...previous, carts: { ...previous.carts, [owner]: rows } };
      });
      toast("Added to your cart");
    },
    updateQuantity(key, quantity) {
      commit((p) => ({
        ...p,
        carts: {
          ...p.carts,
          [owner]: (p.carts[owner] || []).map((item) =>
            cartKey(item) === key
              ? {
                  ...item,
                  quantity: Math.max(
                    1,
                    Math.min(findProduct(item.productId)?.stock || 1, quantity),
                  ),
                }
              : item,
          ),
        },
      }));
    },
    remove(key) {
      commit((p) => ({
        ...p,
        carts: {
          ...p.carts,
          [owner]: (p.carts[owner] || []).filter(
            (item) => cartKey(item) !== key,
          ),
        },
      }));
      toast("Removed from your cart");
    },
    toggleWish(id) {
      commit((p) => {
        const list = p.wishes[owner] || [];
        return {
          ...p,
          wishes: {
            ...p.wishes,
            [owner]: list.includes(id)
              ? list.filter((item) => item !== id)
              : [...list, id],
          },
        };
      });
    },
    saveForLater(key) {
      commit((p) => {
        const item = (p.carts[owner] || []).find((row) => cartKey(row) === key);
        if (!item) return p;
        return {
          ...p,
          carts: {
            ...p.carts,
            [owner]: (p.carts[owner] || []).filter(
              (row) => cartKey(row) !== key,
            ),
          },
          wishes: {
            ...p.wishes,
            [owner]: [...new Set([...(p.wishes[owner] || []), item.productId])],
          },
        };
      });
      toast("Moved to your wishlist");
    },
    async addAddress(fields) {
      if (!profile) throw new Error("Please log in to save an address.");
      const created: Address = {
        ...fields,
        id: crypto.randomUUID(),
        fullName: fields.fullName.trim(),
        phone: fields.phone.trim(),
        line1: fields.line1.trim(),
        line2: fields.line2.trim(),
        city: fields.city.trim(),
        state: fields.state.trim(),
        pincode: fields.pincode.trim(),
        isDefault:
          fields.isDefault || (data.addresses[owner] || []).length === 0,
      };
      commit((p) => {
        const current = p.addresses[owner] || [];
        const updated = created.isDefault
          ? current.map((a) => ({ ...a, isDefault: false }))
          : current;
        return {
          ...p,
          addresses: { ...p.addresses, [owner]: [created, ...updated] },
        };
      });
      toast("Address saved");
      return created;
    },
    async deleteAddress(id) {
      commit((p) => ({
        ...p,
        addresses: {
          ...p.addresses,
          [owner]: (p.addresses[owner] || []).filter((a) => a.id !== id),
        },
      }));
      toast("Address removed");
    },
    async setDefaultAddress(id) {
      commit((p) => ({
        ...p,
        addresses: {
          ...p.addresses,
          [owner]: (p.addresses[owner] || []).map((a) => ({
            ...a,
            isDefault: a.id === id,
          })),
        },
      }));
      toast("Default address updated");
    },
    async validateCoupon(code, subtotal) {
      return evalDemoCoupon(code, subtotal);
    },
    async placeOrder(addressId, paymentMethod, paymentRef, couponCode) {
      if (!profile) throw new Error("Please log in to place an order.");
      const addr = (data.addresses[owner] || []).find(
        (a) => a.id === addressId,
      );
      if (!addr) throw new Error("Choose a valid delivery address.");
      const currentCart = data.carts[owner] || [];
      if (!currentCart.length) throw new Error("Your cart is empty.");
      const items = currentCart.map((row) => {
        const product = findProduct(row.productId);
        if (!product) throw new Error("A product in your cart is unavailable.");
        return {
          id: crypto.randomUUID(),
          productId: product.id,
          productName: product.name,
          image: product.images[0] || "",
          size: row.size,
          color: row.color,
          unitPrice: product.price,
          quantity: row.quantity,
          lineTotal: product.price * row.quantity,
        };
      });
      const subtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
      let appliedCode: string | null = null;
      let discount = 0;
      if (couponCode?.trim()) {
        const check = evalDemoCoupon(couponCode, subtotal);
        if (!check.valid) throw new Error(check.message);
        appliedCode = check.code || null;
        discount = check.discount;
      }
      const order: Order = {
        id: crypto.randomUUID(),
        orderNumber: `MSH-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`,
        status: paymentMethod === "cod" ? "placed" : "confirmed",
        paymentMethod,
        paymentStatus: paymentMethod === "cod" ? "pending" : "paid",
        paymentRef: paymentRef?.trim() || null,
        couponCode: appliedCode,
        discount,
        subtotal,
        deliveryFee: 0,
        total: Math.max(0, subtotal - discount),
        shippingAddress: {
          fullName: addr.fullName,
          phone: addr.phone,
          line1: addr.line1,
          line2: addr.line2,
          city: addr.city,
          state: addr.state,
          pincode: addr.pincode,
        },
        items,
        createdAt: new Date().toISOString(),
        cancelledAt: null,
      };
      commit((p) => ({
        ...p,
        carts: { ...p.carts, [owner]: [] },
        orders: { ...p.orders, [owner]: [order, ...(p.orders[owner] || [])] },
      }));
      toast(`Order ${order.orderNumber} placed`);
      return { id: order.id, orderNumber: order.orderNumber };
    },
    async cancelOrder(orderId) {
      commit((p) => ({
        ...p,
        orders: {
          ...p.orders,
          [owner]: (p.orders[owner] || []).map((o) =>
            o.id === orderId && o.status !== "cancelled"
              ? {
                  ...o,
                  status: "cancelled",
                  paymentStatus:
                    o.paymentStatus === "paid" ? "refunded" : o.paymentStatus,
                  cancelledAt: new Date().toISOString(),
                }
              : o,
          ),
        },
      }));
      toast("Order cancelled");
    },
    async getReviews(productId) {
      return (data.reviews || [])
        .filter((r) => r.productId === productId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async submitReview(productId, input) {
      if (!profile) throw new Error("Please log in to write a review.");
      const comment = input.comment.trim();
      if (comment.length < 5)
        throw new Error("Write at least 5 characters for your review.");
      const review: Review = {
        id: crypto.randomUUID(),
        productId,
        userId: profile.id,
        reviewerName: profile.name,
        rating: Math.max(1, Math.min(5, Math.round(input.rating))),
        title: input.title.trim(),
        comment,
        createdAt: new Date().toISOString(),
      };
      commit((p) => ({
        ...p,
        reviews: [
          review,
          ...(p.reviews || []).filter(
            (r) => !(r.productId === productId && r.userId === profile.id),
          ),
        ],
      }));
      toast("Review saved");
    },
    async deleteReview(reviewId) {
      commit((p) => ({
        ...p,
        reviews: (p.reviews || []).filter(
          (r) => !(r.id === reviewId && r.userId === owner),
        ),
      }));
      toast("Review removed");
    },
    async requestPasswordReset() {
      toast("Password reset emails require the connected Supabase backend.");
    },
    async updatePassword(password) {
      if (!profile) throw new Error("Please log in first.");
      if (password.length < 8)
        throw new Error("Use a password with at least 8 characters.");
      const salt = crypto.randomUUID();
      const hash = await passwordHash(password, salt);
      commit((p) => ({
        ...p,
        accounts: p.accounts.map((a) =>
          a.id === profile.id ? { ...a, salt, hash } : a,
        ),
      }));
      toast("Password updated");
    },
    async signup(name, email, password) {
      const normalized = email.trim().toLowerCase();
      if (name.trim().length < 2)
        throw new Error("Enter a name with at least 2 characters.");
      if (data.accounts.some((a) => a.email === normalized))
        throw new Error(
          "An account with this email already exists. Please log in.",
        );
      if (password.length < 8)
        throw new Error("Use a password with at least 8 characters.");
      const salt = crypto.randomUUID();
      const account: Account = {
        id: crypto.randomUUID(),
        name: name.trim(),
        email: normalized,
        phone: "",
        city: "",
        salt,
        hash: await passwordHash(password, salt),
      };
      commit((p) =>
        mergeSession({ ...p, accounts: [...p.accounts, account] }, account.id),
      );
      toast("Your demo account is ready");
      return "signed-in";
    },
    async login(email, password) {
      const account = data.accounts.find(
        (a) => a.email === email.trim().toLowerCase(),
      );
      if (
        !account ||
        (await passwordHash(password, account.salt)) !== account.hash
      )
        throw new Error(
          "Email or password is incorrect. Try again or create a demo account.",
        );
      commit((p) => mergeSession(p, account.id));
      toast(`Welcome back, ${account.name.split(" ")[0]}`);
    },
    logout() {
      commit((p) => ({ ...p, currentId: null }));
      toast("You have logged out");
    },
    saveProfile(fields) {
      commit((p) => ({
        ...p,
        accounts: p.accounts.map((a) =>
          a.id === owner ? { ...a, ...fields } : a,
        ),
      }));
      toast("Profile saved");
    },
  };
  return (
    <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
  );
}
