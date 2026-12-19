import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import {
  cartKey,
  getCatalog,
  variantStock,
  type CartItem,
  type Product,
} from "./catalog";
import {
  addGuestItem,
  emptyGuest,
  persistGuest,
  readGuest,
  type Guest,
} from "./guest";
import {
  StoreContext,
  type Address,
  type AdminDashboard,
  type CouponResult,
  type Order,
  type OrderItem,
  type PaymentMethod,
  type PaymentStatus,
  type OrderStatus,
  type Profile,
  type PublicResellerShop,
  type ResellerDashboard,
  type Review,
  type SellerApprovalStatus,
  type SellerDashboard,
  type Store,
} from "./store-context";

type AccountData = {
  owner: string;
  profile: Profile;
  cart: CartItem[];
  wishlist: string[];
  addresses: Address[];
  orders: Order[];
};
const isMissingTable = (error: { code?: string; message?: string } | null) =>
  !!error &&
  (error.code === "PGRST205" ||
    error.code === "42P01" ||
    /does not exist|schema cache/i.test(error.message || ""));
const db = supabase!;
const noProducts: Product[] = [];
const message = (error: unknown) =>
  error instanceof Error
    ? error.message
    : typeof error === "object" && error && "message" in error
      ? String(error.message)
      : "Could not save your changes. Please try again.";
async function loadAccount(
  user: User,
  products: Product[],
): Promise<AccountData> {
  const [profile, cart, wishes, addressRes, orderRes] = await Promise.all([
    db
      .from("profiles")
      .select("id,name,phone,city,is_admin")
      .eq("id", user.id)
      .single(),
    db.from("cart_items").select("variant_id,quantity").eq("user_id", user.id),
    db.from("wishlist_items").select("product_id").eq("user_id", user.id),
    db
      .from("addresses")
      .select("id,full_name,phone,line1,line2,city,state,pincode,is_default")
      .eq("user_id", user.id)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false }),
    db
      .from("orders")
      .select(
        "id,order_number,status,payment_method,payment_status,payment_ref,subtotal,delivery_fee,total,shipping_address,created_at,cancelled_at,order_items(id,product_id,product_name,image,size,color,unit_price,quantity,line_total)",
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
  ]);
  for (const result of [profile, cart, wishes])
    if (result.error) throw new Error(result.error.message);
  if (addressRes.error && !isMissingTable(addressRes.error))
    throw new Error(addressRes.error.message);
  if (orderRes.error && !isMissingTable(orderRes.error))
    throw new Error(orderRes.error.message);
  const addresses: Address[] = (addressRes.data || []).map((row) => ({
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    line1: row.line1,
    line2: row.line2,
    city: row.city,
    state: row.state,
    pincode: row.pincode,
    isDefault: row.is_default,
  }));
  const orders: Order[] = (orderRes.data || []).map((row) => ({
    id: row.id,
    orderNumber: row.order_number,
    status: row.status as OrderStatus,
    paymentMethod: row.payment_method as PaymentMethod,
    paymentStatus: row.payment_status as PaymentStatus,
    paymentRef: row.payment_ref,
    couponCode: (row as { coupon_code?: string | null }).coupon_code ?? null,
    discount: Number((row as { discount?: number }).discount ?? 0),
    subtotal: row.subtotal,
    deliveryFee: row.delivery_fee,
    total: row.total,
    shippingAddress: row.shipping_address as Order["shippingAddress"],
    items: (
      (row.order_items || []) as Array<{
        id: string;
        product_id: string;
        product_name: string;
        image: string;
        size: string;
        color: string;
        unit_price: number;
        quantity: number;
        line_total: number;
      }>
    ).map(
      (item): OrderItem => ({
        id: item.id,
        productId: item.product_id,
        productName: item.product_name,
        image: item.image,
        size: item.size,
        color: item.color,
        unitPrice: item.unit_price,
        quantity: item.quantity,
        lineTotal: item.line_total,
      }),
    ),
    createdAt: row.created_at,
    cancelledAt: row.cancelled_at,
  }));
  return {
    owner: user.id,
    profile: {
      id: profile.data!.id,
      phone: profile.data!.phone,
      city: profile.data!.city,
      isAdmin: Boolean((profile.data as { is_admin?: boolean }).is_admin),
      email: user.email || "",
      name: profile.data!.name || user.email?.split("@")[0] || "Shopper",
    },
    cart: (cart.data || []).flatMap((row) => {
      const product = products.find((p) =>
        p.variants?.some((v) => v.id === row.variant_id),
      );
      const variant = product?.variants?.find((v) => v.id === row.variant_id);
      return product && variant
        ? [
            {
              productId: product.id,
              size: variant.size,
              color: variant.color,
              quantity: row.quantity,
            },
          ]
        : [];
    }),
    wishlist: (wishes.data || []).map((row) => row.product_id),
    addresses,
    orders,
  };
}
export function SupabaseStoreProvider({ children }: { children: ReactNode }) {
  const catalog = useQuery({
    queryKey: ["catalog"],
    queryFn: getCatalog,
    staleTime: 60_000,
    retry: 1,
  });
  const products = catalog.data || noProducts;
  const productsRef = useRef(products);
  useEffect(() => {
    productsRef.current = products;
  }, [products]);
  const [session, setSession] = useState<Session | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [account, setAccount] = useState<AccountData | null>(null);
  const accountRef = useRef(account);
  const userRef = useRef<User | null>(null);
  const [guest, setGuest] = useState<Guest>(readGuest);
  const guestRef = useRef(guest);
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState(false);
  const [notice, setNotice] = useState("");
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
  const [pendingCount, setPendingCount] = useState(0);
  const [retry, setRetry] = useState(0);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const hydration = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function toast(text: string) {
    setNotice(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(""), 3500);
  }
  function storeGuest(next: Guest) {
    guestRef.current = next;
    setGuest(next);
    try {
      persistGuest(next);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }
  useEffect(() => {
    let active = true;
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_event, next) => {
      if (active) {
        userRef.current = next?.user || null;
        setSession(next);
        setInitialized(true);
      }
    });
    void db.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setError(error.message);
      userRef.current = data.session?.user || null;
      setSession(data.session);
      setInitialized(true);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
      clearTimeout(timer.current);
    };
  }, []);
  const userId = session?.user.id;
  useEffect(() => {
    const generation = ++hydration.current;
    if (!initialized || !userId || !catalog.data) return;
    const user = userRef.current!;
    void (async () => {
      try {
        const currentGuest = guestRef.current;
        if (currentGuest.cart.length || currentGuest.wishlist.length) {
          const { error } = await db.rpc("merge_guest_data", {
            p_merge_id: currentGuest.mergeId,
            p_cart: currentGuest.cart,
            p_wishlist: currentGuest.wishlist,
          });
          if (error) throw error;
          if (
            generation !== hydration.current ||
            userRef.current?.id !== user.id
          )
            return;
          storeGuest(emptyGuest());
        }
        const loaded = await loadAccount(user, productsRef.current);
        if (
          generation === hydration.current &&
          userRef.current?.id === user.id
        ) {
          accountRef.current = loaded;
          setAccount(loaded);
          setError("");
        }
      } catch (e) {
        if (generation === hydration.current)
          setError(`Could not load your account: ${message(e)}`);
      }
    })();
    return () => {
      hydration.current = generation + 1;
    };
  }, [initialized, userId, catalog.data, retry]);
  useEffect(() => {
    const refresh = () => {
      if (userRef.current && !document.hidden) setRetry((value) => value + 1);
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  function enqueue(
    task: (user: User | null) => Promise<void>,
    success?: string,
  ) {
    const expected = userRef.current?.id;
    setPendingCount((n) => n + 1);
    const work = queue.current
      .then(async () => {
        if (userRef.current?.id !== expected)
          throw new Error("Your account changed. Please try again.");
        setError("");
        const user = userRef.current;
        if (user && accountRef.current?.owner !== user.id)
          throw new Error("Your account is still loading. Please try again.");
        await task(user);
        if (user && userRef.current?.id === user.id) {
          const loaded = await loadAccount(user, productsRef.current);
          if (userRef.current?.id === user.id) {
            accountRef.current = loaded;
            setAccount(loaded);
          }
        }
        if (success) toast(success);
      })
      .catch((e) => {
        setError(message(e));
      })
      .finally(() => setPendingCount((n) => n - 1));
    queue.current = work;
    return work;
  }
  function variantId(item: CartItem) {
    const id = productsRef.current
      .find((p) => p.id === item.productId)
      ?.variants?.find(
        (v) => v.size === item.size && v.color === item.color,
      )?.id;
    if (!id) throw new Error("This product option is no longer available.");
    return id;
  }
  const signedIn = !!session?.user;
  const current = account?.owner === userId ? account : null;
  const cart = signedIn ? current?.cart || [] : guest.cart;
  const wishlist = signedIn ? current?.wishlist || [] : guest.wishlist;
  const addresses = signedIn ? current?.addresses || [] : [];
  const orders = signedIn ? current?.orders || [] : [];
  const value: Store = {
    backend: "supabase",
    products,
    loading:
      !initialized ||
      catalog.isPending ||
      (!!userId && !current && !error && !catalog.isError),
    pending: pendingCount > 0,
    error: catalog.error?.message || error,
    reload() {
      void catalog.refetch();
      setRetry((n) => n + 1);
    },
    clearError() {
      setError("");
    },
    profile: current?.profile || null,
    cart,
    wishlist,
    addresses,
    orders,
    resellerMode: !current?.profile?.isAdmin && resellerMode,
    activeShopSlug,
    toggleResellerMode() {
      if (current?.profile?.isAdmin) {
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
      void enqueue(async (user) => {
        if (!user) {
          storeGuest(addGuestItem(guestRef.current, item, productsRef.current));
          return;
        }
        const { error } = await db.rpc("change_cart_item", {
          p_product_id: item.productId,
          p_size: item.size,
          p_color: item.color,
          p_delta: item.quantity,
        });
        if (error) throw error;
      }, "Added to your cart");
    },
    updateQuantity(key, quantity) {
      void enqueue(async (user) => {
        const rows = user ? accountRef.current!.cart : guestRef.current.cart;
        const item = rows.find((row) => cartKey(row) === key);
        if (!item) return;
        if (!user) {
          const p = productsRef.current.find((p) => p.id === item.productId);
          if (
            !p ||
            quantity < 1 ||
            quantity > Math.min(12, variantStock(p, item.size, item.color))
          )
            throw new Error("That quantity is not available.");
          storeGuest({
            ...guestRef.current,
            mergeId: crypto.randomUUID(),
            cart: rows.map((row) =>
              cartKey(row) === key ? { ...row, quantity } : row,
            ),
          });
          return;
        }
        const { error } = await db.rpc("change_cart_item", {
          p_product_id: item.productId,
          p_size: item.size,
          p_color: item.color,
          p_quantity: quantity,
        });
        if (error) throw error;
      });
    },
    remove(key) {
      void enqueue(async (user) => {
        if (!user) {
          storeGuest({
            ...guestRef.current,
            mergeId: crypto.randomUUID(),
            cart: guestRef.current.cart.filter((row) => cartKey(row) !== key),
          });
          return;
        }
        const item = accountRef.current!.cart.find(
          (row) => cartKey(row) === key,
        );
        if (!item) return;
        const { error } = await db
          .from("cart_items")
          .delete()
          .eq("user_id", user.id)
          .eq("variant_id", variantId(item));
        if (error) throw error;
      }, "Removed from your cart");
    },
    toggleWish(id) {
      void enqueue(async (user) => {
        if (!user) {
          const list = guestRef.current.wishlist;
          storeGuest({
            ...guestRef.current,
            mergeId: crypto.randomUUID(),
            wishlist: list.includes(id)
              ? list.filter((value) => value !== id)
              : [...list, id],
          });
          return;
        }
        const saved = accountRef.current!.wishlist.includes(id);
        const { error } = saved
          ? await db
              .from("wishlist_items")
              .delete()
              .eq("user_id", user.id)
              .eq("product_id", id)
          : await db
              .from("wishlist_items")
              .insert({ user_id: user.id, product_id: id });
        if (error) throw error;
      });
    },
    saveForLater(key) {
      void enqueue(async (user) => {
        const item = (
          user ? accountRef.current!.cart : guestRef.current.cart
        ).find((row) => cartKey(row) === key);
        if (!item) return;
        if (!user) {
          storeGuest({
            ...guestRef.current,
            mergeId: crypto.randomUUID(),
            cart: guestRef.current.cart.filter((row) => cartKey(row) !== key),
            wishlist: [
              ...new Set([...guestRef.current.wishlist, item.productId]),
            ],
          });
          return;
        }
        const { error } = await db.rpc("save_cart_for_later", {
          p_variant_id: variantId(item),
        });
        if (error) throw error;
      }, "Moved to your wishlist");
    },
    async addAddress(fields) {
      const user = userRef.current;
      if (!user) throw new Error("Please log in to save an address.");
      const makeDefault =
        fields.isDefault || (accountRef.current?.addresses.length || 0) === 0;
      if (makeDefault) {
        const { error: resetError } = await db
          .from("addresses")
          .update({ is_default: false })
          .eq("user_id", user.id);
        if (resetError) throw new Error(resetError.message);
      }
      const { data, error } = await db
        .from("addresses")
        .insert({
          user_id: user.id,
          full_name: fields.fullName.trim(),
          phone: fields.phone.trim(),
          line1: fields.line1.trim(),
          line2: fields.line2.trim(),
          city: fields.city.trim(),
          state: fields.state.trim(),
          pincode: fields.pincode.trim(),
          is_default: makeDefault,
        })
        .select("id,full_name,phone,line1,line2,city,state,pincode,is_default")
        .single();
      if (error || !data)
        throw new Error(error?.message || "Could not save your address.");
      const loaded = await loadAccount(user, productsRef.current);
      if (userRef.current?.id === user.id) {
        accountRef.current = loaded;
        setAccount(loaded);
      }
      toast("Address saved");
      return {
        id: data.id,
        fullName: data.full_name,
        phone: data.phone,
        line1: data.line1,
        line2: data.line2,
        city: data.city,
        state: data.state,
        pincode: data.pincode,
        isDefault: data.is_default,
      };
    },
    async deleteAddress(id) {
      const user = userRef.current;
      if (!user) throw new Error("Please log in again.");
      const { error } = await db
        .from("addresses")
        .delete()
        .eq("user_id", user.id)
        .eq("id", id);
      if (error) throw new Error(error.message);
      const loaded = await loadAccount(user, productsRef.current);
      if (userRef.current?.id === user.id) {
        accountRef.current = loaded;
        setAccount(loaded);
      }
      toast("Address removed");
    },
    async setDefaultAddress(id) {
      const user = userRef.current;
      if (!user) throw new Error("Please log in again.");
      const { error: resetError } = await db
        .from("addresses")
        .update({ is_default: false })
        .eq("user_id", user.id);
      if (resetError) throw new Error(resetError.message);
      const { error } = await db
        .from("addresses")
        .update({ is_default: true })
        .eq("user_id", user.id)
        .eq("id", id);
      if (error) throw new Error(error.message);
      const loaded = await loadAccount(user, productsRef.current);
      if (userRef.current?.id === user.id) {
        accountRef.current = loaded;
        setAccount(loaded);
      }
      toast("Default address updated");
    },
    async validateCoupon(code, subtotal) {
      const { data, error } = await db.rpc("calculate_coupon_discount", {
        p_code: code,
        p_subtotal: subtotal,
      });
      if (error) {
        return {
          valid: false,
          discount: 0,
          message: error.message || "Could not validate coupon right now.",
        } satisfies CouponResult;
      }
      return data as CouponResult;
    },
    async placeOrder(addressId, paymentMethod, paymentRef, couponCode, shopSlug) {
      const user = userRef.current;
      if (!user) throw new Error("Please log in to place an order.");
      await queue.current;
      const effectiveShop = (shopSlug ?? activeShopSlug)?.trim() || null;
      const { data, error } = await db.rpc("place_order", {
        p_address_id: addressId,
        p_payment_method: paymentMethod,
        p_payment_ref: paymentRef || null,
        p_coupon_code: couponCode?.trim() || null,
        p_shop_slug: effectiveShop,
      });
      if (error) throw new Error(error.message);
      setActiveShopSlug(null);
      const result = data as { id: string; orderNumber: string };
      void catalog.refetch();
      const loaded = await loadAccount(user, productsRef.current);
      if (userRef.current?.id === user.id) {
        accountRef.current = loaded;
        setAccount(loaded);
      }
      toast(`Order ${result.orderNumber} placed`);
      return result;
    },
    async cancelOrder(orderId) {
      const user = userRef.current;
      if (!user) throw new Error("Please log in again.");
      const { error } = await db.rpc("cancel_order", {
        p_order_id: orderId,
      });
      if (error) throw new Error(error.message);
      void catalog.refetch();
      const loaded = await loadAccount(user, productsRef.current);
      if (userRef.current?.id === user.id) {
        accountRef.current = loaded;
        setAccount(loaded);
      }
      toast("Order cancelled");
    },
    async getReviews(productId) {
      const { data, error } = await db
        .from("product_reviews")
        .select("id,product_id,user_id,reviewer_name,rating,title,comment,created_at")
        .eq("product_id", productId)
        .order("created_at", { ascending: false });
      if (error) {
        if (isMissingTable(error)) return [];
        throw new Error(error.message);
      }
      return (data || []).map(
        (r): Review => ({
          id: r.id,
          productId: r.product_id,
          userId: r.user_id,
          reviewerName: r.reviewer_name,
          rating: r.rating,
          title: r.title,
          comment: r.comment,
          createdAt: r.created_at,
        }),
      );
    },
    async submitReview(productId, input) {
      const user = userRef.current;
      if (!user || !accountRef.current)
        throw new Error("Please log in to write a review.");
      const comment = input.comment.trim();
      if (comment.length < 5)
        throw new Error("Write at least 5 characters for your review.");
      const { error } = await db.from("product_reviews").upsert(
        {
          product_id: productId,
          user_id: user.id,
          reviewer_name: accountRef.current.profile.name,
          rating: Math.max(1, Math.min(5, Math.round(input.rating))),
          title: input.title.trim(),
          comment,
        },
        { onConflict: "product_id,user_id" },
      );
      if (error) throw new Error(error.message);
      toast("Review saved");
    },
    async deleteReview(reviewId) {
      const user = userRef.current;
      if (!user) throw new Error("Please log in again.");
      const { error } = await db
        .from("product_reviews")
        .delete()
        .eq("id", reviewId)
        .eq("user_id", user.id);
      if (error) throw new Error(error.message);
      toast("Review removed");
    },
    async getResellerDashboard(): Promise<ResellerDashboard | null> {
      const user = userRef.current;
      if (!user) return null;
      const { data, error } = await db.rpc("get_my_reseller_dashboard");
      if (error) throw new Error(error.message);
      return (data as ResellerDashboard | null) || null;
    },
    async saveResellerShop({ shopName, slug, bio }) {
      const user = userRef.current;
      if (!user) throw new Error("Please log in to manage your shop.");
      if (current?.profile?.isAdmin)
        throw new Error("Admin accounts cannot create a reseller shop.");
      const { error } = await db.rpc("upsert_reseller_shop", {
        p_shop_name: shopName,
        p_slug: slug,
        p_bio: bio,
      });
      if (error) throw new Error(error.message);
      toast("Shop saved");
    },
    async upsertResellerItem(productId, margin) {
      const user = userRef.current;
      if (!user) throw new Error("Please log in first.");
      if (current?.profile?.isAdmin)
        throw new Error("Admin accounts cannot add products to a reseller shop.");
      const { error } = await db.rpc("upsert_reseller_item", {
        p_product_id: productId,
        p_margin: Math.round(margin),
      });
      if (error) throw new Error(error.message);
      toast("Added to your shop");
    },
    async removeResellerItem(productId) {
      const user = userRef.current;
      if (!user) throw new Error("Please log in again.");
      const { data: shop, error: shopError } = await db
        .from("reseller_shops")
        .select("id")
        .eq("owner_id", user.id)
        .single();
      if (shopError || !shop)
        throw new Error(shopError?.message || "Shop not found.");
      const { error } = await db
        .from("reseller_shop_items")
        .delete()
        .eq("shop_id", shop.id)
        .eq("product_id", productId);
      if (error) throw new Error(error.message);
      toast("Removed from your shop");
    },
    async getPublicResellerShop(
      slug,
      trackView = true,
    ): Promise<PublicResellerShop | null> {
      const { data, error } = await db.rpc("get_public_reseller_shop", {
        p_slug: slug,
        p_track_view: trackView,
      });
      if (error) throw new Error(error.message);
      if (!data) return null;
      const raw = data as {
        id: string;
        shopName: string;
        slug: string;
        bio: string;
        isDemo: boolean;
        products: Array<{
          id: string;
          name: string;
          category: string;
          description: string;
          material: string;
          price: number;
          images: string[];
          rating: number;
          reviews: number;
          variants: Array<{
            id: string;
            size: string;
            color: string;
            stock: number;
          }>;
        }>;
      };
      return {
        id: raw.id,
        shopName: raw.shopName,
        slug: raw.slug,
        bio: raw.bio,
        isDemo: raw.isDemo,
        products: (raw.products || []).map(
          (p): Product => ({
            id: p.id,
            name: p.name,
            category: p.category,
            description: p.description,
            material: p.material,
            price: p.price,
            images: p.images,
            rating: Number(p.rating),
            reviews: p.reviews,
            sizes: [...new Set(p.variants.map((v) => v.size))],
            colors: [...new Set(p.variants.map((v) => v.color))],
            stock: Math.max(0, ...p.variants.map((v) => v.stock)),
            variants: p.variants,
            source: "",
          }),
        ),
      };
    },
    async getAdminDashboard(): Promise<AdminDashboard> {
      const { data, error } = await db.rpc("admin_get_dashboard");
      if (error) throw new Error(error.message);
      return data as AdminDashboard;
    },
    async adminUpdateOrderStatus(orderId, status) {
      const { error } = await db.rpc("admin_update_order_status", {
        p_order_id: orderId,
        p_status: status,
      });
      if (error) throw new Error(error.message);
      toast(`Order marked ${status}`);
    },
    async adminUpsertProduct(input) {
      const { error } = await db.rpc("admin_upsert_product", {
        p_id: input.id || "",
        p_name: input.name,
        p_category: input.category,
        p_description: input.description,
        p_material: input.material,
        p_price: Math.round(input.price),
        p_image: input.image,
        p_stock: Math.round(input.stock),
        p_sizes: input.sizes,
        p_active: input.active,
      });
      if (error) throw new Error(error.message);
      void catalog.refetch();
      toast("Product saved");
    },
    async adminDeleteProduct(productId) {
      const { error } = await db.rpc("admin_delete_product", {
        p_id: productId,
      });
      if (error) throw new Error(error.message);
      void catalog.refetch();
      toast("Product deactivated");
    },
    async adminUpsertCoupon(input) {
      const { error } = await db.rpc("admin_upsert_coupon", {
        p_code: input.code,
        p_description: input.description,
        p_discount_type: input.discountType,
        p_discount_value: Math.round(input.discountValue),
        p_min_subtotal: Math.round(input.minSubtotal),
        p_max_discount: input.maxDiscount ? Math.round(input.maxDiscount) : null,
        p_active: input.active,
      });
      if (error) throw new Error(error.message);
      toast(`Coupon ${input.code.toUpperCase()} saved`);
    },
    async adminSetUserAdmin(userId, isAdmin) {
      const { error } = await db.rpc("admin_set_user_admin", {
        p_user_id: userId,
        p_is_admin: isAdmin,
      });
      if (error) throw new Error(error.message);
      toast(isAdmin ? "User promoted to admin" : "Admin access removed");
    },
    async adminReviewProduct(productId, decision, reason = "") {
      const { error } = await db.rpc("admin_review_product", {
        p_product_id: productId,
        p_decision: decision,
        p_reason: reason,
      });
      if (error) throw new Error(error.message);
      void catalog.refetch();
      toast(
        decision === "approved"
          ? "Seller listing approved & live"
          : "Seller listing rejected",
      );
    },
    async getSellerDashboard(): Promise<SellerDashboard | null> {
      const { data, error } = await db.rpc("seller_get_dashboard");
      if (error) throw new Error(error.message);
      return (data as SellerDashboard | null) || null;
    },
    async registerSellerStore(input) {
      const { error } = await db.rpc("seller_register_store", {
        p_store_name: input.storeName,
        p_slug: input.slug,
        p_business_phone: input.businessPhone,
        p_pickup_city: input.pickupCity,
        p_gst_number: input.gstNumber,
        p_bio: input.bio,
      });
      if (error) throw new Error(error.message);
      toast("Seller store saved");
    },
    async uploadSellerImage(file) {
      const user = userRef.current;
      if (!user) throw new Error("Please log in to upload product images.");
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
        throw new Error("Upload a JPG, PNG, or WebP image.");
      if (file.size > 3 * 1024 * 1024)
        throw new Error("Image must be 3 MB or smaller.");
      const ext =
        file.type === "image/png"
          ? "png"
          : file.type === "image/webp"
            ? "webp"
            : "jpg";
      const path = `sellers/${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error } = await db.storage
        .from("product-images")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw new Error(error.message);
      const { data } = db.storage.from("product-images").getPublicUrl(path);
      return data.publicUrl;
    },
    async sellerUpsertProduct(input) {
      const { data, error } = await db.rpc("seller_upsert_product", {
        p_id: input.id || "",
        p_name: input.name,
        p_category: input.category,
        p_description: input.description,
        p_material: input.material,
        p_price: Math.round(input.price),
        p_image: input.image,
        p_stock: Math.round(input.stock),
        p_sizes: input.sizes,
      });
      if (error) throw new Error(error.message);
      const result = data as {
        id: string;
        approvalStatus: SellerApprovalStatus;
        active: boolean;
      };
      if (result.active) void catalog.refetch();
      toast(
        result.approvalStatus === "pending"
          ? "Listing submitted for admin approval"
          : "Listing updated",
      );
      return result;
    },
    async sellerDeleteProduct(productId) {
      const { error } = await db.rpc("seller_delete_product", {
        p_id: productId,
      });
      if (error) throw new Error(error.message);
      void catalog.refetch();
      toast("Listing paused");
    },
    async requestPasswordReset(email) {
      const { error } = await db.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        { redirectTo: `${window.location.origin}/auth/reset` },
      );
      if (error) throw new Error(error.message);
      toast("Check your email for a password reset link");
    },
    async updatePassword(password) {
      if (password.length < 8)
        throw new Error("Use a password with at least 8 characters.");
      const { error } = await db.auth.updateUser({ password });
      if (error) throw new Error(error.message);
      toast("Password updated");
    },
    async signup(name, email, password) {
      if (name.trim().length < 2)
        throw new Error("Enter a name with at least 2 characters.");
      const { data, error } = await db.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: { name: name.trim() },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) throw error;
      return data.session ? "signed-in" : "confirmation-required";
    },
    async login(email, password) {
      const { error } = await db.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) throw error;
    },
    async logout() {
      await queue.current;
      const { error } = await db.auth.signOut({ scope: "local" });
      if (error) {
        setError(error.message);
        return;
      }
      accountRef.current = null;
      setAccount(null);
      toast("You have logged out");
    },
    saveProfile(fields) {
      void enqueue(async (user) => {
        if (!user) throw new Error("Please log in to update your profile.");
        const { error, data } = await db
          .from("profiles")
          .update(fields)
          .eq("id", user.id)
          .select("id")
          .single();
        if (error || !data) throw error || new Error("Profile was not saved.");
      }, "Profile saved");
    },
  };
  return (
    <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
  );
}
