export interface Address {
  _id?: string;
  label?: string;
  fullName: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone: string;
  isDefault?: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'customer' | 'admin';
  avatar?: string;
  emailVerified: boolean;
  hasPassword?: boolean;
  addresses: Address[];
  createdAt?: string;
}

export interface Subcategory {
  slug: string;
  name: string;
}

export interface Category {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  subcategories?: Subcategory[];
  sortOrder?: number;
  isActive: boolean;
  productCount?: number;
}

export interface Variant {
  sku: string;
  size?: string;
  color?: string;
  stock: number;
}

export interface Spec {
  label: string;
  value: string;
}

export interface Product {
  _id: string;
  title: string;
  slug: string;
  description?: string;
  price: number;
  compareAtPrice?: number;
  discountPercent?: number;
  images: string[];
  category: Pick<Category, '_id' | 'name' | 'slug'> | string;
  subcategory?: string;
  brand: string;
  variants?: Variant[];
  specs?: Spec[];
  gstRate?: number;
  hsnCode?: string;
  ratingAverage: number;
  ratingCount: number;
  tags?: string[];
  isActive?: boolean;
  isFeatured?: boolean;
  isTrending?: boolean;
  isBestseller?: boolean;
  isNewArrival?: boolean;
  totalStock: number;
  soldCount?: number;
  returnDays?: number;
  createdAt?: string;
}

export interface Meta {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface HomeData {
  categories: Category[];
  featured: Product[];
  trending: Product[];
  bestsellers: Product[];
  deals: Product[];
  newArrivals: Product[];
  under999: Product[];
  brands: { name: string; count: number; image?: string; minPrice: number }[];
}

export interface Facets {
  brands: { name: string; count: number }[];
  price: { min: number; max: number };
  subcategories: { slug: string; name: string; count: number }[];
  total: number;
}

export interface SuggestItem {
  _id: string;
  title: string;
  slug: string;
  brand: string;
  price: number;
  compareAtPrice?: number;
  discountPercent?: number;
  images?: string[];
  ratingAverage?: number;
  totalStock?: number;
  category?: { name: string; slug: string };
}

export interface Serviceability {
  serviceable: boolean;
  pincode: string;
  city?: string | null;
  state?: string | null;
  codAvailable?: boolean;
  eta?: { standard: string; express: string } | null;
  estimatedDays?: { standard: [number, number]; express: [number, number] } | null;
  message?: string;
}

export interface CartItem {
  productId: string;
  sku: string;
  qty: number;
}

export interface PricedLine {
  productId: string;
  sku: string;
  slug: string;
  title: string;
  brand: string;
  image?: string;
  variantLabel: string;
  unitPrice: number;
  qty: number;
  lineTotal: number;
  stock: number;
  gstRate: number;
}

export interface CartIssue {
  productId: string;
  sku: string;
  type: 'unavailable' | 'out_of_stock' | 'stock_adjusted';
  message: string;
}

export interface GstBucket {
  rate: number;
  taxable: number;
  tax: number;
}

export interface PricedCart {
  lines: PricedLine[];
  issues: CartIssue[];
  coupon: { code: string; description?: string } | null;
  couponError?: string;
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  taxableValue: number;
  total: number;
  gstBreakdown: GstBucket[];
  shippingMethod: 'standard' | 'express';
  freeShippingThreshold: number;
  freeShippingGap: number;
}

export interface OrderItem {
  product: string;
  sku: string;
  title: string;
  brand?: string;
  image?: string;
  variantLabel?: string;
  unitPrice: number;
  qty: number;
  gstRate?: number;
}

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded' | 'partially_refunded';
export type FulfillmentStatus = 'pending' | 'confirmed' | 'processing' | 'shipped' | 'out_for_delivery' | 'delivered' | 'cancelled';

export interface Order {
  _id: string;
  orderNumber: string;
  user?: string | { _id: string; name: string; email: string };
  email: string;
  items: OrderItem[];
  shippingAddress: Address;
  shippingMethod: string;
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  taxableValue: number;
  gstBreakdown: GstBucket[];
  total: number;
  couponCode?: string;
  paymentMethod: 'upi' | 'card' | 'cod' | 'stripe';
  paymentGateway: 'demo' | 'stripe' | 'cod';
  paymentStatus: PaymentStatus;
  paymentReference?: string;
  fulfillmentStatus: FulfillmentStatus;
  refundedCents: number;
  paidAt?: string;
  codCollectedAt?: string;
  cancelledAt?: string;
  cancelReason?: string;
  deliveredAt?: string;
  expectedDeliveryDate?: string;
  trackingNumber?: string;
  trackingCarrier?: string;
  simulatedTracking?: boolean;
  timeline: { status: string; note?: string; at: string }[];
  createdAt: string;
  updatedAt?: string;
}

export interface Review {
  _id: string;
  userName: string;
  rating: number;
  title?: string;
  body: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface Coupon {
  _id: string;
  code: string;
  description?: string;
  type: 'percent' | 'fixed';
  value: number;
  minSubtotal: number;
  maxDiscount?: number;
  expiresAt?: string;
  usageLimit?: number;
  usedCount: number;
  isActive: boolean;
  createdAt?: string;
}

export interface ApiConfig {
  googleEnabled: boolean;
  googleClientId: string | null;
  stripeEnabled: boolean;
  demoPaymentsEnabled: boolean;
  freeShippingThreshold: number;
}

export interface AdminStats {
  revenueByDay: { date: string; revenue: number; orders: number }[];
  totalRevenue: number;
  paidOrders: number;
  totalOrders: number;
  customers: number;
  products: number;
  toFulfil: number;
  codPending: number;
  recentOrders: {
    _id: string;
    orderNumber: string;
    email: string;
    customerName: string | null;
    total: number;
    paymentStatus: PaymentStatus;
    paymentMethod: Order['paymentMethod'];
    fulfillmentStatus: FulfillmentStatus;
    items: { title: string; qty: number; image?: string }[];
    createdAt: string;
  }[];
  statusBreakdown: { status: FulfillmentStatus; count: number }[];
  topProducts: { productId: string; title: string; image?: string; units: number; revenue: number }[];
  lowStock: { _id: string; title: string; slug: string; image?: string; sku: string; stock: number }[];
}

export interface AdminUser {
  _id: string;
  name: string;
  email: string;
  role: 'customer' | 'admin';
  isActive: boolean;
  emailVerified: boolean;
  createdAt: string;
  addresses?: Address[];
  addressCount?: number;
  ordersCount?: number;
  totalSpent?: number;
}

export interface AdminUserDetail {
  user: Omit<AdminUser, 'addressCount' | 'ordersCount' | 'totalSpent'> & { addresses: Address[] };
  orders: Order[];
  stats: { orders: number; spent: number };
}
