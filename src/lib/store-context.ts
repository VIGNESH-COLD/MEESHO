import { createContext, useContext } from "react";
import type { CartItem, Product } from "./catalog";
export type Profile = {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
};
export type Store = {
  backend: "demo" | "supabase";
  products: Product[];
  loading: boolean;
  pending: boolean;
  error: string;
  reload: () => void;
  clearError: () => void;
  profile: Profile | null;
  cart: CartItem[];
  wishlist: string[];
  notice: string;
  storageError: boolean;
  toast: (message: string) => void;
  add: (item: CartItem) => void;
  updateQuantity: (key: string, quantity: number) => void;
  remove: (key: string) => void;
  saveForLater: (key: string) => void;
  toggleWish: (id: string) => void;
  signup: (
    name: string,
    email: string,
    password: string,
  ) => Promise<"signed-in" | "confirmation-required">;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void | Promise<void>;
  saveProfile: (profile: Pick<Profile, "name" | "phone" | "city">) => void;
};
export const StoreContext = createContext<Store | null>(null);
export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error("Missing StoreProvider");
  return value;
}
