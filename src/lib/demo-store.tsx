import { useState, type ReactNode } from "react";
import {
  StoreContext,
  type Address,
  type AdminCoupon,
  type AdminDashboard,
  type CouponResult,
  type Order,
  type Profile,
  type PublicResellerShop,
  type ResellerDashboard,
  type ResellerOrder,
  type Review,
  type SellerDashboard,
  type SellerProduct,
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

type StoredShop = {
  id: string;
  ownerId: string | null;
  shopName: string;
  slug: string;
  bio: string;
  isDemo: boolean;
  views: number;
  ordersCount: number;
  totalProfit: number;
  items: Array<{ id: string; productId: string; margin: number; addedAt: string }>;
  orders: ResellerOrder[];
};
const SEED_DEMO_SHOP: StoredShop = {
  id: "demo-priya-styles",
  ownerId: null,
  shopName: "Priya Styles",
  slug: "priya-styles",
  bio: "Curated ethnic wear, festive kurtis, and everyday favourites handpicked by Priya.",
  isDemo: true,
  views: 142,
  ordersCount: 0,
  totalProfit: 0,
  items: products
    .slice()
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 6)
    .map((p, i) => ({
      id: `demo-item-${i}`,
      productId: p.id,
      margin: [120, 150, 99, 180, 110, 140][i] || 100,
      addedAt: new Date(Date.now() - i * 86400000).toISOString(),
    })),
  orders: [],
};
type StoredSeller = {
  id: string;
  userId: string;
  storeName: string;
  slug: string;
  businessPhone: string;
  pickupCity: string;
  gstNumber: string;
  bio: string;
  status: "pending" | "approved" | "suspended";
  createdAt: string;
};
type StoredSellerProduct = SellerProduct & { sellerId: string };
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
  shops: StoredShop[];
  sellers: StoredSeller[];
  sellerProducts: StoredSellerProduct[];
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
  shops: [SEED_DEMO_SHOP],
  sellers: [],
  sellerProducts: [],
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
        shops:
          Array.isArray(value.shops) && value.shops.length
            ? value.shops
            : [SEED_DEMO_SHOP],
        sellers: Array.isArray(value.sellers) ? value.sellers : [],
        sellerProducts: Array.isArray(value.sellerProducts)
          ? value.sellerProducts
          : [],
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
  const [resellerMode, setResellerMode] = useState(false);
  const [activeShopSlug, setActiveShopSlugState] = useState<string | null>(
    () => {
      try {
        return localStorage.getItem("meesho-active-shop") || null;
      } catch {
        return null;
      }
    },
  );
  function setActiveShopSlug(slug: string | null) {
    setActiveShopSlugState(slug);
    try {
      if (slug) localStorage.setItem("meesho-active-shop", slug);
      else localStorage.removeItem("meesho-active-shop");
    } catch {
      /* Ignore storage failure */
    }
  }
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
    resellerMode: !profile?.isAdmin && resellerMode,
    activeShopSlug,
    toggleResellerMode() {
      if (profile?.isAdmin) {
        toast("Reseller Mode is disabled for admin accounts");
        return;
      }
      setResellerMode((prev) => {
        toast(prev ? "Reseller Mode off" : "Reseller Mode on");
        return !prev;
      });
    },
    setActiveShopSlug,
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
    async placeOrder(addressId, paymentMethod, paymentRef, couponCode, shopSlug) {
      if (!profile) throw new Error("Please log in to place an order.");
      const addr = (data.addresses[owner] || []).find(
        (a) => a.id === addressId,
      );
      if (!addr) throw new Error("Choose a valid delivery address.");
      const currentCart = data.carts[owner] || [];
      if (!currentCart.length) throw new Error("Your cart is empty.");
      const targetSlug = (shopSlug ?? activeShopSlug)?.trim().toLowerCase() || null;
      const shop = targetSlug
        ? data.shops.find((s) => s.slug === targetSlug)
        : undefined;
      let orderProfit = 0;
      const items = currentCart.map((row) => {
        const product = findProduct(row.productId);
        if (!product) throw new Error("A product in your cart is unavailable.");
        const margin = shop
          ? shop.items.find((i) => i.productId === product.id)?.margin || 0
          : 0;
        const unitPrice = product.price + margin;
        orderProfit += margin * row.quantity;
        return {
          id: crypto.randomUUID(),
          productId: product.id,
          productName: product.name,
          image: product.images[0] || "",
          size: row.size,
          color: row.color,
          unitPrice,
          quantity: row.quantity,
          lineTotal: unitPrice * row.quantity,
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
        shops:
          shop && orderProfit > 0
            ? p.shops.map((s) =>
                s.id === shop.id
                  ? {
                      ...s,
                      ordersCount: s.ordersCount + 1,
                      totalProfit: s.totalProfit + orderProfit,
                      orders: [
                        {
                          id: order.id,
                          orderNumber: order.orderNumber,
                          profit: orderProfit,
                          status: "active",
                          createdAt: order.createdAt,
                        },
                        ...s.orders,
                      ],
                    }
                  : s,
              )
            : p.shops,
      }));
      setActiveShopSlug(null);
      toast(`Order ${order.orderNumber} placed`);
      return { id: order.id, orderNumber: order.orderNumber };
    },
    async cancelOrder(orderId) {
      commit((p) => {
        const ord = (p.orders[owner] || []).find((o) => o.id === orderId);
        const orderNumber = ord?.orderNumber;
        return {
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
          shops: orderNumber
            ? p.shops.map((s) => {
                const match = s.orders.find(
                  (ro) => ro.orderNumber === orderNumber && ro.status === "active",
                );
                if (!match) return s;
                return {
                  ...s,
                  ordersCount: Math.max(0, s.ordersCount - 1),
                  totalProfit: Math.max(0, s.totalProfit - match.profit),
                  orders: s.orders.map((ro) =>
                    ro.id === match.id ? { ...ro, status: "cancelled" } : ro,
                  ),
                };
              })
            : p.shops,
        };
      });
      toast("Order cancelled");
    },
    async getResellerDashboard(): Promise<ResellerDashboard | null> {
      if (!profile) return null;
      const shop = data.shops.find((s) => s.ownerId === profile.id);
      if (!shop) return null;
      return {
        id: shop.id,
        shopName: shop.shopName,
        slug: shop.slug,
        bio: shop.bio,
        views: shop.views,
        ordersCount: shop.ordersCount,
        totalProfit: shop.totalProfit,
        items: shop.items.flatMap((item) => {
          const p = findProduct(item.productId);
          return p
            ? [
                {
                  id: item.id,
                  productId: p.id,
                  productName: p.name,
                  category: p.category,
                  image: p.images[0] || "",
                  basePrice: p.price,
                  margin: item.margin,
                  customerPrice: p.price + item.margin,
                  addedAt: item.addedAt,
                },
              ]
            : [];
        }),
        orders: shop.orders,
      };
    },
    async saveResellerShop({ shopName, slug, bio }) {
      if (!profile) throw new Error("Please log in to manage your shop.");
      if (profile.isAdmin)
        throw new Error("Admin accounts cannot create a reseller shop.");
      const cleanName = shopName.trim();
      const cleanSlug = slug.trim().toLowerCase();
      if (cleanName.length < 2 || cleanName.length > 70)
        throw new Error("Shop name must be between 2 and 70 characters.");
      if (!/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(cleanSlug))
        throw new Error(
          "Shop link must be 3–50 lowercase letters, numbers, or hyphens.",
        );
      if (
        data.shops.some(
          (s) => s.slug === cleanSlug && s.ownerId !== profile.id,
        )
      )
        throw new Error("That shop link is already taken. Try another one.");
      commit((p) => {
        const existing = p.shops.find((s) => s.ownerId === profile.id);
        if (existing) {
          return {
            ...p,
            shops: p.shops.map((s) =>
              s.id === existing.id
                ? { ...s, shopName: cleanName, slug: cleanSlug, bio: bio.trim() }
                : s,
            ),
          };
        }
        return {
          ...p,
          shops: [
            ...p.shops,
            {
              id: crypto.randomUUID(),
              ownerId: profile.id,
              shopName: cleanName,
              slug: cleanSlug,
              bio: bio.trim(),
              isDemo: false,
              views: 0,
              ordersCount: 0,
              totalProfit: 0,
              items: [],
              orders: [],
            },
          ],
        };
      });
      toast("Shop saved");
    },
    async upsertResellerItem(productId, margin) {
      if (!profile) throw new Error("Please log in first.");
      if (!Number.isFinite(margin) || margin < 0 || margin > 50000)
        throw new Error("Enter a margin between ₹0 and ₹50,000.");
      const shop = data.shops.find((s) => s.ownerId === profile.id);
      if (!shop) throw new Error("Create your reseller shop first.");
      commit((p) => ({
        ...p,
        shops: p.shops.map((s) => {
          if (s.id !== shop.id) return s;
          const exists = s.items.some((i) => i.productId === productId);
          return {
            ...s,
            items: exists
              ? s.items.map((i) =>
                  i.productId === productId
                    ? { ...i, margin: Math.round(margin) }
                    : i,
                )
              : [
                  {
                    id: crypto.randomUUID(),
                    productId,
                    margin: Math.round(margin),
                    addedAt: new Date().toISOString(),
                  },
                  ...s.items,
                ],
          };
        }),
      }));
      toast("Added to your shop");
    },
    async removeResellerItem(productId) {
      if (!profile) return;
      commit((p) => ({
        ...p,
        shops: p.shops.map((s) =>
          s.ownerId === profile.id
            ? { ...s, items: s.items.filter((i) => i.productId !== productId) }
            : s,
        ),
      }));
      toast("Removed from your shop");
    },
    async getPublicResellerShop(
      slug,
      trackView = true,
    ): Promise<PublicResellerShop | null> {
      const clean = slug.trim().toLowerCase();
      const shop = data.shops.find((s) => s.slug === clean);
      if (!shop) return null;
      if (trackView) {
        commit((p) => ({
          ...p,
          shops: p.shops.map((s) =>
            s.id === shop.id ? { ...s, views: s.views + 1 } : s,
          ),
        }));
      }
      return {
        id: shop.id,
        shopName: shop.shopName,
        slug: shop.slug,
        bio: shop.bio,
        isDemo: shop.isDemo,
        products: shop.items.flatMap((item) => {
          const p = findProduct(item.productId);
          return p ? [{ ...p, price: p.price + item.margin }] : [];
        }),
      };
    },
    async getAdminDashboard(): Promise<AdminDashboard> {
      const allOrders = Object.values(data.orders).flat();
      return {
        kpis: {
          revenue: allOrders
            .filter((o) => o.status !== "cancelled")
            .reduce((sum, o) => sum + o.total, 0),
          orders: allOrders.filter((o) => o.status !== "cancelled").length,
          products:
            products.length +
            data.sellerProducts.filter(
              (p) => p.approvalStatus === "approved" && p.active,
            ).length,
          pendingProducts: data.sellerProducts.filter(
            (p) => p.approvalStatus === "pending",
          ).length,
          users: data.accounts.length,
          sellers: data.sellers.length,
          resellers: data.shops.filter((s) => !s.isDemo).length,
        },
        orders: allOrders.map((o) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          status: o.status,
          paymentMethod: o.paymentMethod,
          paymentStatus: o.paymentStatus,
          couponCode: o.couponCode,
          discount: o.discount,
          subtotal: o.subtotal,
          total: o.total,
          customerName: o.shippingAddress.fullName,
          city: o.shippingAddress.city,
          itemCount: o.items.reduce((s, i) => s + i.quantity, 0),
          createdAt: o.createdAt,
        })),
        coupons: DEMO_COUPONS.map((c): AdminCoupon => ({
          code: c.code,
          description: c.description,
          discountType: c.type,
          discountValue: c.value,
          minSubtotal: c.minSubtotal,
          maxDiscount: c.maxDiscount ?? null,
          active: true,
        })),
        products: [
          ...data.sellerProducts.map((sp) => ({
            id: sp.id,
            name: sp.name,
            category: sp.category,
            description: sp.description,
            material: sp.material,
            price: sp.price,
            images: sp.images,
            rating: 0,
            reviews: 0,
            active: sp.active,
            sellerId: sp.sellerId,
            sellerName:
              data.sellers.find((s) => s.id === sp.sellerId)?.storeName || null,
            approvalStatus: sp.approvalStatus,
            rejectionReason: sp.rejectionReason,
            variants: sp.variants,
          })),
          ...products.map((p) => ({
            id: p.id,
            name: p.name,
            category: p.category,
            description: p.description,
            material: p.material,
            price: p.price,
            images: p.images,
            rating: p.rating,
            reviews: p.reviews,
            active: true,
            approvalStatus: "approved" as const,
            variants: (p.sizes || ["Free Size"]).map((s) => ({
              id: `${p.id}-${s}`,
              size: s,
              color: "Original",
              stock: p.stock,
            })),
          })),
        ],
        sellers: data.sellers.map((s) => {
          const own = data.sellerProducts.filter((sp) => sp.sellerId === s.id);
          const ownerAcc = data.accounts.find((a) => a.id === s.userId);
          return {
            id: s.id,
            storeName: s.storeName,
            slug: s.slug,
            ownerName: ownerAcc?.name || "Seller",
            ownerEmail: ownerAcc?.email || "",
            businessPhone: s.businessPhone,
            pickupCity: s.pickupCity,
            gstNumber: s.gstNumber,
            status: s.status,
            productCount: own.length,
            liveCount: own.filter(
              (p) => p.approvalStatus === "approved" && p.active,
            ).length,
            pendingCount: own.filter((p) => p.approvalStatus === "pending")
              .length,
            totalSales: 0,
            createdAt: s.createdAt,
          };
        }),
        resellers: data.shops.map((s) => {
          const ownerAcc = data.accounts.find((a) => a.id === s.ownerId);
          return {
            id: s.id,
            shopName: s.shopName,
            slug: s.slug,
            bio: s.bio,
            ownerId: s.ownerId,
            ownerName: ownerAcc?.name || (s.isDemo ? "Demo Showcase" : "Customer"),
            ownerEmail: ownerAcc?.email || "",
            isDemo: s.isDemo,
            itemsCount: s.items.length,
            views: s.views,
            ordersCount: s.ordersCount,
            totalProfit: s.totalProfit,
            createdAt: new Date().toISOString(),
          };
        }),
        users: data.accounts.map((a) => {
          const userOrders = (data.orders[a.id] || []).filter(
            (o) => o.status !== "cancelled",
          );
          const shop = data.shops.find(
            (s) => s.ownerId === a.id && !s.isDemo,
          );
          const seller = data.sellers.find((s) => s.userId === a.id);
          return {
            id: a.id,
            name: a.name,
            email: a.email,
            phone: a.phone,
            city: a.city,
            isAdmin: a.id === profile?.id,
            orderCount: userOrders.length,
            totalSpent: userOrders.reduce((s, o) => s + o.total, 0),
            shopSlug: shop?.slug || null,
            resellerShopName: shop?.shopName || null,
            resellerItemsCount: shop?.items.length || 0,
            resellerOrdersCount: shop?.ordersCount || 0,
            resellerTotalProfit: shop?.totalProfit || 0,
            sellerSlug: seller?.slug || null,
            sellerStoreName: seller?.storeName || null,
            createdAt: new Date().toISOString(),
          };
        }),
      };
    },
    async adminUpdateOrderStatus(orderId, status) {
      commit((p) => {
        const nextOrders: Record<string, Order[]> = {};
        for (const [k, list] of Object.entries(p.orders)) {
          nextOrders[k] = list.map((o) =>
            o.id === orderId ? { ...o, status } : o,
          );
        }
        return { ...p, orders: nextOrders };
      });
      toast(`Order updated to ${status}`);
    },
    async adminUpsertProduct() {
      toast("Product edits persist when connected to Supabase.");
    },
    async adminDeleteProduct() {
      toast("Product edits persist when connected to Supabase.");
    },
    async adminUpsertCoupon() {
      toast("Coupon edits persist when connected to Supabase.");
    },
    async adminSetUserAdmin() {
      toast("Role edits persist when connected to Supabase.");
    },
    async adminReviewProduct(productId, decision, reason = "") {
      commit((p) => ({
        ...p,
        sellerProducts: p.sellerProducts.map((sp) =>
          sp.id === productId
            ? {
                ...sp,
                approvalStatus: decision,
                active: decision === "approved",
                rejectionReason: decision === "rejected" ? reason.trim() : "",
              }
            : sp,
        ),
      }));
      toast(
        decision === "approved" ? "Listing approved" : "Listing rejected",
      );
    },
    async getSellerDashboard(): Promise<SellerDashboard | null> {
      if (!profile) return null;
      const seller = data.sellers.find((s) => s.userId === profile.id);
      if (!seller) return null;
      const own = data.sellerProducts.filter((sp) => sp.sellerId === seller.id);
      return {
        id: seller.id,
        storeName: seller.storeName,
        slug: seller.slug,
        businessPhone: seller.businessPhone,
        pickupCity: seller.pickupCity,
        gstNumber: seller.gstNumber,
        bio: seller.bio,
        status: seller.status,
        kpis: {
          liveProducts: own.filter(
            (p) => p.approvalStatus === "approved" && p.active,
          ).length,
          pendingApprovals: own.filter((p) => p.approvalStatus === "pending")
            .length,
          unitsSold: 0,
          pendingPayout: 0,
          settledPayout: 0,
        },
        products: own,
        orders: [],
      };
    },
    async registerSellerStore(input) {
      if (!profile) throw new Error("Please log in to register as a seller.");
      const cleanName = input.storeName.trim();
      const cleanSlug = input.slug.trim().toLowerCase();
      if (cleanName.length < 2 || cleanName.length > 70)
        throw new Error("Store name must be 2–70 characters.");
      if (!/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(cleanSlug))
        throw new Error(
          "Store link must be 3–50 lowercase letters, numbers, or hyphens.",
        );
      if (
        data.sellers.some(
          (s) => s.slug === cleanSlug && s.userId !== profile.id,
        )
      )
        throw new Error("That store link is already taken. Try another one.");
      commit((p) => {
        const exists = p.sellers.find((s) => s.userId === profile.id);
        if (exists) {
          return {
            ...p,
            sellers: p.sellers.map((s) =>
              s.userId === profile.id
                ? {
                    ...s,
                    storeName: cleanName,
                    slug: cleanSlug,
                    businessPhone: input.businessPhone.trim(),
                    pickupCity: input.pickupCity.trim(),
                    gstNumber: input.gstNumber.trim().toUpperCase(),
                    bio: input.bio.trim(),
                  }
                : s,
            ),
          };
        }
        return {
          ...p,
          sellers: [
            ...p.sellers,
            {
              id: crypto.randomUUID(),
              userId: profile.id,
              storeName: cleanName,
              slug: cleanSlug,
              businessPhone: input.businessPhone.trim(),
              pickupCity: input.pickupCity.trim(),
              gstNumber: input.gstNumber.trim().toUpperCase(),
              bio: input.bio.trim(),
              status: "approved",
              createdAt: new Date().toISOString(),
            },
          ],
        };
      });
      toast("Seller store saved");
    },
    async uploadSellerImage(file) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
        throw new Error("Upload a JPG, PNG, or WebP image.");
      if (file.size > 3 * 1024 * 1024)
        throw new Error("Image must be 3 MB or smaller.");
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read image file."));
        reader.readAsDataURL(file);
      });
    },
    async sellerUpsertProduct(input) {
      if (!profile) throw new Error("Please log in to list products.");
      const seller = data.sellers.find((s) => s.userId === profile.id);
      if (!seller) throw new Error("Complete seller onboarding first.");
      const sizes = input.sizes.length ? input.sizes : ["Free Size"];
      const existing = input.id
        ? data.sellerProducts.find(
            (sp) => sp.id === input.id && sp.sellerId === seller.id,
          )
        : undefined;
      const id = existing?.id || `slr-${crypto.randomUUID().slice(0, 8)}`;
      const approvalStatus =
        existing?.approvalStatus === "approved" ? "approved" : "pending";
      const active = existing ? existing.approvalStatus === "approved" && existing.active : false;
      const next: StoredSellerProduct = {
        id,
        sellerId: seller.id,
        name: input.name.trim(),
        category: input.category,
        description: input.description.trim(),
        material: input.material.trim() || "See product description",
        price: Math.round(input.price),
        images: [input.image.trim() || "/assets/category-0.webp"],
        active,
        approvalStatus,
        rejectionReason: "",
        sizes,
        stock: Math.round(input.stock) * sizes.length,
        variants: sizes.map((size) => ({
          id: `${id}-${size}`,
          size,
          color: "Original",
          stock: Math.round(input.stock),
        })),
        createdAt: existing?.createdAt || new Date().toISOString(),
      };
      commit((p) => ({
        ...p,
        sellerProducts: existing
          ? p.sellerProducts.map((sp) => (sp.id === id ? next : sp))
          : [next, ...p.sellerProducts],
      }));
      toast(
        approvalStatus === "pending"
          ? "Submitted for admin approval"
          : "Listing updated",
      );
      return { id, approvalStatus, active };
    },
    async sellerDeleteProduct(productId) {
      commit((p) => ({
        ...p,
        sellerProducts: p.sellerProducts.map((sp) =>
          sp.id === productId ? { ...sp, active: false } : sp,
        ),
      }));
      toast("Listing paused");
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
