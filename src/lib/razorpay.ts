import { supabase } from "./supabase";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

export const RAZORPAY_KEY_ID =
  (import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined)?.trim() || "";

export const isRazorpayEnabled = () => Boolean(RAZORPAY_KEY_ID && supabase);

function loadRazorpayScript(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export async function payWithRazorpay(params: {
  addressId: string;
  paymentMethod: "upi" | "card";
  couponCode?: string;
  shopSlug?: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
}): Promise<{ id: string; orderNumber: string }> {
  if (!supabase) throw new Error("Online payments require Supabase.");
  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    throw new Error("Could not load Razorpay Checkout. Please try again.");
  }

  const { data: orderData, error: createError } = await supabase.functions.invoke(
    "razorpay-order",
    {
      body: {
        action: "create",
        couponCode: params.couponCode || null,
        shopSlug: params.shopSlug || null,
      },
    },
  );
  if (createError || !orderData?.orderId) {
    throw new Error(
      createError?.message ||
        orderData?.error ||
        "Could not start Razorpay checkout.",
    );
  }

  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: orderData.keyId || RAZORPAY_KEY_ID,
      amount: orderData.amount,
      currency: orderData.currency || "INR",
      order_id: orderData.orderId,
      name: "Meesho Storefront",
      description: "Order payment",
      prefill: {
        name: params.customerName,
        email: params.customerEmail,
        contact: params.customerPhone || "",
      },
      theme: { color: "#9f2089" },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          const { data: verified, error: verifyError } =
            await supabase!.functions.invoke("razorpay-order", {
              body: {
                action: "verify",
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
                addressId: params.addressId,
                paymentMethod: params.paymentMethod,
                couponCode: params.couponCode || null,
                shopSlug: params.shopSlug || null,
              },
            });
          if (verifyError || !verified?.id) {
            reject(
              new Error(
                verifyError?.message ||
                  verified?.error ||
                  "Payment verification failed.",
              ),
            );
            return;
          }
          resolve(verified as { id: string; orderNumber: string });
        } catch (err) {
          reject(err);
        }
      },
      modal: {
        ondismiss: () => reject(new Error("Payment was cancelled.")),
      },
    });
    rzp.open();
  });
}
