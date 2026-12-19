import type { ReactNode } from "react";
import { supabase } from "./supabase";
import { DemoStoreProvider } from "./demo-store";
import { SupabaseStoreProvider } from "./supabase-store";
export function StoreProvider({ children }: { children: ReactNode }) {
  return supabase ? (
    <SupabaseStoreProvider>{children}</SupabaseStoreProvider>
  ) : (
    <DemoStoreProvider>{children}</DemoStoreProvider>
  );
}
