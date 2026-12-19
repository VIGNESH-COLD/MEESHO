import { useState, type ReactNode } from "react";
import { StoreContext, type Store, type Profile } from "./store-context";
import { cartKey, findProduct, products, type CartItem } from "./catalog";

type Account = Profile & { salt: string; hash: string };
type Data = {
  version: 1;
  accounts: Account[];
  currentId: string | null;
  carts: Record<string, CartItem[]>;
  wishes: Record<string, string[]>;
};
const blank: Data = {
  version: 1,
  accounts: [],
  currentId: null,
  carts: {},
  wishes: {},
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
      return value;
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
