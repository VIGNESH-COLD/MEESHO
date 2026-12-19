import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (Boolean(url) !== Boolean(key))
  throw new Error(
    "Set both Supabase variables in .env.local, then restart Vite.",
  );
if (key?.startsWith("sb_secret_"))
  throw new Error("Use a publishable key in the frontend, never a secret key.");
export const supabase =
  url && key
    ? createClient(url, key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null;
export const backend = supabase ? "supabase" : "demo";
