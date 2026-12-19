import { createContext, useContext } from "react";
import type { CartItem, Product } from "./catalog";
export type Profile = {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  isAdmin?: boolean;
};
export type AdminOrder = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  couponCode: string | null;
  discount: number;
  subtotal: number;
  total: number;
  customerName: string;
  city: string;
  itemCount: number;
  createdAt: string;
};
export type AdminCoupon = {
  code: string;
  description: string;
  discountType: "percent" | "flat";
  discountValue: number;
  minSubtotal: number;
  maxDiscount: number | null;
  active: boolean;
};
export type SellerApprovalStatus = "pending" | "approved" | "rejected";
export type SellerProduct = {
  id: string;
  name: string;
  category: string;
  description: string;
  material: string;
  price: number;
  images: string[];
  active: boolean;
  approvalStatus: SellerApprovalStatus;
  rejectionReason: string;
  sizes: string[];
  stock: number;
  variants: Array<{ id: string; size: string; color: string; stock: number }>;
  createdAt: string;
};
export type SellerOrderItem = {
  id: string;
  orderId: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  productId: string;
  productName: string;
  size: string;
  quantity: number;
  unitPrice: number;
  sellerEarning: number;
  city: string;
  createdAt: string;
};
export type SellerDashboard = {
  id: string;
  storeName: string;
  slug: string;
  businessPhone: string;
  pickupCity: string;
  gstNumber: string;
  bio: string;
  status: "pending" | "approved" | "suspended";
  kpis: {
    liveProducts: number;
    pendingApprovals: number;
    unitsSold: number;
    pendingPayout: number;
    settledPayout: number;
  };
  products: SellerProduct[];
  orders: SellerOrderItem[];
};
export type AdminSeller = {
  id: string;
  storeName: string;
  slug: string;
  ownerName?: string;
  ownerEmail: string;
  businessPhone?: string;
  pickupCity: string;
  gstNumber?: string;
  status: "pending" | "approved" | "suspended";
  productCount: number;
  liveCount: number;
  pendingCount: number;
  totalSales: number;
  createdAt: string;
};
export type AdminReseller = {
  id: string;
  shopName: string;
  slug: string;
  bio: string;
  ownerId: string | null;
  ownerName: string;
  ownerEmail: string;
  isDemo: boolean;
  itemsCount: number;
  views: number;
  ordersCount: number;
  totalProfit: number;
  createdAt: string;
};
export type AdminProduct = {
  id: string;
  name: string;
  category: string;
  description: string;
  material: string;
  price: number;
  images: string[];
  rating: number;
  reviews: number;
  active: boolean;
  sellerId?: string | null;
  sellerName?: string | null;
  approvalStatus?: SellerApprovalStatus;
  rejectionReason?: string;
  variants: Array<{ id: string; size: string; color: string; stock: number }>;
};
export type AdminUser = {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  isAdmin: boolean;
  orderCount: number;
  totalSpent: number;
  shopSlug: string | null;
  resellerShopName?: string | null;
  resellerItemsCount?: number;
  resellerOrdersCount?: number;
  resellerTotalProfit?: number;
  sellerSlug?: string | null;
  sellerStoreName?: string | null;
  createdAt: string;
};
export type AdminDashboard = {
  kpis: {
    revenue: number;
    orders: number;
    products: number;
    pendingProducts?: number;
    users: number;
    sellers?: number;
    resellers?: number;
  };
  orders: AdminOrder[];
  coupons: AdminCoupon[];
  products: AdminProduct[];
  users: AdminUser[];
  sellers?: AdminSeller[];
  resellers?: AdminReseller[];
};
export type Address = {
  id: string;
  fullName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
};
export type NewAddress = Omit<Address, "id">;
export type PaymentMethod = "cod" | "upi" | "card";
export type OrderStatus =
  | "placed"
  | "confirmed"
  | "shipped"
  | "delivered"
  | "cancelled";
export type PaymentStatus = "pending" | "paid" | "refunded";
export type CouponResult = {
  valid: boolean;
  code?: string;
  discount: number;
  description?: string;
  message: string;
};
export type Review = {
  id: string;
  productId: string;
  userId: string;
  reviewerName: string;
  rating: number;
  title: string;
  comment: string;
  createdAt: string;
};
export type ResellerShopItem = {
  id: string;
  productId: string;
  productName: string;
  category: string;
  image: string;
  basePrice: number;
  margin: number;
  customerPrice: number;
  addedAt: string;
};
export type ResellerOrder = {
  id: string;
  orderNumber: string;
  profit: number;
  status: "active" | "cancelled";
  createdAt: string;
};
export type ResellerDashboard = {
  id: string;
  shopName: string;
  slug: string;
  bio: string;
  views: number;
  ordersCount: number;
  totalProfit: number;
  items: ResellerShopItem[];
  orders: ResellerOrder[];
};
export type PublicResellerShop = {
  id: string;
  shopName: string;
  slug: string;
  bio: string;
  isDemo: boolean;
  products: Product[];
};
export type OrderItem = {
  id: string;
  productId: string;
  productName: string;
  image: string;
  size: string;
  color: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
};
export type Order = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentRef: string | null;
  couponCode: string | null;
  discount: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
  shippingAddress: Omit<Address, "id" | "isDefault">;
  items: OrderItem[];
  createdAt: string;
  cancelledAt: string | null;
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
  addresses: Address[];
  orders: Order[];
  resellerMode: boolean;
  activeShopSlug: string | null;
  toggleResellerMode: () => void;
  setActiveShopSlug: (slug: string | null) => void;
  notice: string;
  storageError: boolean;
  toast: (message: string) => void;
  add: (item: CartItem) => void;
  updateQuantity: (key: string, quantity: number) => void;
  remove: (key: string) => void;
  saveForLater: (key: string) => void;
  toggleWish: (id: string) => void;
  addAddress: (address: NewAddress) => Promise<Address>;
  deleteAddress: (id: string) => Promise<void>;
  setDefaultAddress: (id: string) => Promise<void>;
  validateCoupon: (code: string, subtotal: number) => Promise<CouponResult>;
  placeOrder: (
    addressId: string,
    paymentMethod: PaymentMethod,
    paymentRef?: string,
    couponCode?: string,
    shopSlug?: string | null,
  ) => Promise<{ id: string; orderNumber: string }>;
  cancelOrder: (orderId: string) => Promise<void>;
  getReviews: (productId: string) => Promise<Review[]>;
  submitReview: (
    productId: string,
    input: { rating: number; title: string; comment: string },
  ) => Promise<void>;
  deleteReview: (reviewId: string) => Promise<void>;
  getResellerDashboard: () => Promise<ResellerDashboard | null>;
  saveResellerShop: (input: {
    shopName: string;
    slug: string;
    bio: string;
  }) => Promise<void>;
  upsertResellerItem: (productId: string, margin: number) => Promise<void>;
  removeResellerItem: (productId: string) => Promise<void>;
  getPublicResellerShop: (
    slug: string,
    trackView?: boolean,
  ) => Promise<PublicResellerShop | null>;
  getAdminDashboard: () => Promise<AdminDashboard>;
  adminUpdateOrderStatus: (
    orderId: string,
    status: OrderStatus,
  ) => Promise<void>;
  adminUpsertProduct: (input: {
    id?: string;
    name: string;
    category: string;
    description: string;
    material: string;
    price: number;
    image: string;
    stock: number;
    sizes: string[];
    active: boolean;
  }) => Promise<void>;
  adminDeleteProduct: (productId: string) => Promise<void>;
  adminUpsertCoupon: (input: AdminCoupon) => Promise<void>;
  adminSetUserAdmin: (userId: string, isAdmin: boolean) => Promise<void>;
  adminReviewProduct: (
    productId: string,
    decision: "approved" | "rejected",
    reason?: string,
  ) => Promise<void>;
  getSellerDashboard: () => Promise<SellerDashboard | null>;
  registerSellerStore: (input: {
    storeName: string;
    slug: string;
    businessPhone: string;
    pickupCity: string;
    gstNumber: string;
    bio: string;
  }) => Promise<void>;
  uploadSellerImage: (file: File) => Promise<string>;
  sellerUpsertProduct: (input: {
    id?: string;
    name: string;
    category: string;
    description: string;
    material: string;
    price: number;
    image: string;
    stock: number;
    sizes: string[];
  }) => Promise<{ id: string; approvalStatus: SellerApprovalStatus; active: boolean }>;
  sellerDeleteProduct: (productId: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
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
