// Supabase Edge Function: Razorpay Order Creation & HMAC-SHA256 Verification
// Required Supabase secrets:
//   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET
// Optional frontend env var (Cloudflare Pages / .env.local):
//   VITE_RAZORPAY_KEY_ID (same public key_id)

import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(message),
  );
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const keyId = Deno.env.get("RAZORPAY_KEY_ID");
  const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

  if (!keyId || !keySecret) {
    return json(
      { error: "Razorpay keys are not configured on the server." },
      503,
    );
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Please log in first." }, 401);

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return json({ error: "Invalid session." }, 401);

  const body = await req.json();
  const action = body?.action;

  if (action === "create") {
    const couponCode = body?.couponCode ? String(body.couponCode).trim() : null;
    const shopSlug = body?.shopSlug ? String(body.shopSlug).trim().toLowerCase() : null;

    // Compute exact server-side payable amount from the caller's cart.
    const { data: cartRows, error: cartErr } = await supabase
      .from("cart_items")
      .select("quantity, product_variants(product_id, products(price))")
      .eq("user_id", user.id);
    if (cartErr || !cartRows?.length) {
      return json({ error: "Your cart is empty." }, 400);
    }

    let shopMargins: Record<string, number> = {};
    if (shopSlug) {
      const { data: pubShop } = await supabase.rpc("get_public_reseller_shop", {
        p_slug: shopSlug,
        p_track_view: false,
      });
      if (pubShop?.products) {
        for (const sp of pubShop.products) {
          shopMargins[sp.id] = Number(sp.price);
        }
      }
    }

    let subtotal = 0;
    for (const row of cartRows as Array<{
      quantity: number;
      product_variants: { product_id: string; products: { price: number } };
    }>) {
      const basePrice = Number(row.product_variants.products.price);
      const unitPrice = shopMargins[row.product_variants.product_id] ?? basePrice;
      subtotal += unitPrice * row.quantity;
    }

    let discount = 0;
    if (couponCode) {
      const { data: cRes } = await supabase.rpc("calculate_coupon_discount", {
        p_code: couponCode,
        p_subtotal: subtotal,
      });
      if (!cRes?.valid) return json({ error: cRes?.message || "Invalid coupon." }, 400);
      discount = Number(cRes.discount || 0);
    }

    const totalInr = Math.max(1, subtotal - discount);
    const authToken = btoa(`${keyId}:${keySecret}`);
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: totalInr * 100, // paise
        currency: "INR",
        receipt: `msh_${crypto.randomUUID().slice(0, 12)}`,
      }),
    });
    const rzpOrder = await rzpRes.json();
    if (!rzpRes.ok) {
      return json(
        { error: rzpOrder?.error?.description || "Razorpay order failed." },
        502,
      );
    }

    return json({
      keyId,
      orderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
    });
  }

  if (action === "verify") {
    const razorpayOrderId = String(body?.razorpayOrderId || "");
    const razorpayPaymentId = String(body?.razorpayPaymentId || "");
    const razorpaySignature = String(body?.razorpaySignature || "");
    const addressId = String(body?.addressId || "");
    const paymentMethod = body?.paymentMethod === "upi" ? "upi" : "card";
    const couponCode = body?.couponCode ? String(body.couponCode).trim() : null;
    const shopSlug = body?.shopSlug ? String(body.shopSlug).trim().toLowerCase() : null;

    const expected = await hmacSha256Hex(
      keySecret,
      `${razorpayOrderId}|${razorpayPaymentId}`,
    );
    if (!timingSafeEqual(expected, razorpaySignature)) {
      return json({ error: "Payment signature verification failed." }, 400);
    }

    const { data: placed, error: orderErr } = await supabase.rpc("place_order", {
      p_address_id: addressId,
      p_payment_method: paymentMethod,
      p_payment_ref: razorpayPaymentId,
      p_coupon_code: couponCode,
      p_shop_slug: shopSlug,
    });
    if (orderErr) return json({ error: orderErr.message }, 400);
    return json(placed);
  }

  return json({ error: "Unsupported action." }, 400);
});
