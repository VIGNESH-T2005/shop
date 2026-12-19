/** Formats integer paise as Indian rupees: 129900 → ₹1,299. */
export const formatINR = (paise: number) => {
  const value = (paise ?? 0) / 100;
  return `₹${value.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
};
/** Alias kept for readability in components. */
export const money = formatINR;

/** Rupee text input value (e.g. "1,299" or "1299.5") → integer paise. Returns NaN for invalid input. */
export const rupeesToPaise = (input: string | number) => {
  const cleaned = String(input).replace(/[₹,\s]/g, '');
  if (!cleaned || !/^\d+(\.\d{0,2})?$/.test(cleaned)) return NaN;
  return Math.round(Number(cleaned) * 100);
};
/** Integer paise → plain rupee input string ("1299"). */
export const paiseToRupees = (paise?: number | null) => (paise === undefined || paise === null ? '' : String(paise / 100));

export const formatDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }) : '';
export const formatDateTime = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString('en-IN', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : '';
export const date = formatDate;

/** Adds Mon–Sat business days, mirroring backend/src/services/shipping.service.ts. */
export const addBusinessDays = (days: number, from = new Date()) => {
  const d = new Date(from);
  let added = 0;
  while (added < days) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0) added++;
  }
  return d;
};
/** Short weekday date for delivery estimates, e.g. "Wed, 23 Dec". */
export const formatDeliveryDate = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

export const discountPct = (price: number, compare?: number) =>
  compare && compare > price ? Math.round((1 - price / compare) * 100) : 0;

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const statusLabel: Record<string, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  processing: 'Processing',
  shipped: 'Shipped',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  paid: 'Paid',
  refunded: 'Refunded',
  partially_refunded: 'Partly refunded',
  failed: 'Failed',
  placed: 'Order placed',
  created: 'Awaiting payment',
};

export const paymentMethodLabel = (order: { paymentMethod?: string; paymentGateway?: string }) => {
  if (order.paymentMethod === 'cod') return 'Cash on Delivery';
  if (order.paymentMethod === 'stripe') return 'Card / UPI via Stripe';
  if (order.paymentMethod === 'upi') return 'UPI';
  if (order.paymentMethod === 'card') return 'Card';
  return 'Payment';
};
export const gatewayBadge = (order: { paymentGateway?: string; paymentMethod?: string }) => {
  if (order.paymentMethod === 'cod') return 'Pay on delivery';
  if (order.paymentGateway === 'stripe') return 'Stripe test mode';
  return 'Demo payment';
};

export const orderStatusTone: Record<string, string> = {
  pending: 'bg-gold/15 text-[#8a6100]',
  confirmed: 'bg-saffron/15 text-[#b04a19]',
  processing: 'bg-saffron/15 text-[#b04a19]',
  shipped: 'bg-maroon/10 text-maroon',
  out_for_delivery: 'bg-maroon/10 text-maroon',
  delivered: 'bg-ok/10 text-ok',
  cancelled: 'bg-danger/10 text-danger',
  paid: 'bg-ok/10 text-ok',
  failed: 'bg-danger/10 text-danger',
  refunded: 'bg-ink/[0.07] text-ink/70',
  partially_refunded: 'bg-ink/[0.07] text-ink/70',
};

export const shopPathCategory = (slug: string) => `/category/${slug}`;

/** Picks a readable variant label. */
export const variantLabel = (v: { size?: string; color?: string }) => [v.size, v.color].filter(Boolean).join(' / ');
