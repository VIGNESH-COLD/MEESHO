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
import { StoreContext, type Profile, type Store } from "./store-context";

type AccountData = {
  owner: string;
  profile: Profile;
  cart: CartItem[];
  wishlist: string[];
};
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
  const [profile, cart, wishes] = await Promise.all([
    db.from("profiles").select("id,name,phone,city").eq("id", user.id).single(),
    db.from("cart_items").select("variant_id,quantity").eq("user_id", user.id),
    db.from("wishlist_items").select("product_id").eq("user_id", user.id),
  ]);
  for (const result of [profile, cart, wishes])
    if (result.error) throw new Error(result.error.message);
  return {
    owner: user.id,
    profile: {
      ...profile.data!,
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
