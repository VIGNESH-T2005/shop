import { Types } from 'mongoose';
import { Coupon, ICoupon } from '../models/Coupon';
import { IProduct, Product } from '../models/Product';
import { formatINR } from '../utils/india';

export interface CartItemInput {
  productId: string;
  sku: string;
  qty: number;
}

/** All money values in this service are integer paise (INR) and inclusive of GST. */
export const FREE_SHIPPING_THRESHOLD = 99900; // ₹999

export const SHIPPING_METHODS = {
  standard: { id: 'standard', label: 'Standard Delivery', eta: '3–5 business days', cents: 4900, freeOverCents: FREE_SHIPPING_THRESHOLD as number | null },
  express: { id: 'express', label: 'Express Delivery', eta: '1–2 business days', cents: 14900, freeOverCents: null as number | null },
} as const;
export type ShippingMethodId = keyof typeof SHIPPING_METHODS;

export function shippingCost(method: ShippingMethodId, subtotalAfterDiscount: number) {
  const m = SHIPPING_METHODS[method];
  if (subtotalAfterDiscount <= 0) return 0;
  if (m.freeOverCents !== null && subtotalAfterDiscount >= m.freeOverCents) return 0;
  return m.cents;
}

/** Pure coupon evaluation, kept separate so it is trivially testable. */
export function evaluateCoupon(
  coupon: Pick<ICoupon, 'type' | 'value' | 'minSubtotal' | 'maxDiscount' | 'expiresAt' | 'usageLimit' | 'usedCount' | 'isActive'> | null,
  subtotal: number,
  now = new Date(),
): { discount: number; error?: string } {
  if (!coupon || !coupon.isActive) return { discount: 0, error: 'That coupon code is not valid.' };
  if (coupon.expiresAt && coupon.expiresAt < now) return { discount: 0, error: 'That coupon has expired.' };
  if (coupon.usageLimit !== undefined && coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    return { discount: 0, error: 'That coupon has reached its usage limit.' };
  }
  if (subtotal < coupon.minSubtotal) {
    return { discount: 0, error: `Add items worth ${formatINR(coupon.minSubtotal - subtotal)} more to use this coupon.` };
  }
  let discount = coupon.type === 'percent' ? Math.floor((subtotal * Math.min(coupon.value, 100)) / 100) : coupon.value;
  if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
  return { discount: Math.min(discount, subtotal) };
}

export interface GstBucket {
  rate: number;
  taxable: number;
  tax: number;
}

/**
 * Prices are GST-inclusive, so GST is extracted from the selling price rather than added on top.
 * Coupon discounts are spread across lines proportionally before extracting tax at each line's own rate.
 * Shipping is charged inclusive of 18% GST.
 */
export function computeTotals(p: {
  lines: { lineTotal: number; gstRate: number }[];
  subtotal: number;
  discount: number;
  shippingMethod: ShippingMethodId;
}) {
  const subtotal = p.subtotal;
  const discount = Math.min(p.discount, subtotal);
  const net = subtotal - discount;
  const shipping = shippingCost(p.shippingMethod, net);
  const buckets = new Map<number, GstBucket>();
  const add = (rate: number, taxable: number, tax: number) => {
    const b = buckets.get(rate) ?? { rate, taxable: 0, tax: 0 };
    b.taxable += taxable;
    b.tax += tax;
    buckets.set(rate, b);
  };
  let allocated = 0;
  p.lines.forEach((line, idx) => {
    const isLast = idx === p.lines.length - 1;
    const lineDiscount = isLast ? discount - allocated : subtotal > 0 ? Math.round((discount * line.lineTotal) / subtotal) : 0;
    allocated += lineDiscount;
    const lineNet = Math.max(0, line.lineTotal - lineDiscount);
    const taxable = Math.round((lineNet * 100) / (100 + line.gstRate));
    add(line.gstRate, taxable, lineNet - taxable);
  });
  if (shipping > 0) {
    const taxable = Math.round((shipping * 100) / 118);
    add(18, taxable, shipping - taxable);
  }
  const gstBreakdown = [...buckets.values()].filter((b) => b.taxable > 0 || b.tax > 0).sort((a, b) => a.rate - b.rate);
  const tax = gstBreakdown.reduce((n, b) => n + b.tax, 0);
  const taxableValue = gstBreakdown.reduce((n, b) => n + b.taxable, 0);
  return { subtotal, discount, shipping, tax, taxableValue, total: net + shipping, gstBreakdown };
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

/** The server is the only source of truth for prices, stock and totals. Client prices are never read. */
export async function priceCart(rawItems: CartItemInput[], opts: { couponCode?: string; shippingMethod?: ShippingMethodId } = {}) {
  const merged = new Map<string, CartItemInput>();
  for (const i of rawItems) {
    const k = `${i.productId}:${i.sku}`;
    const prev = merged.get(k);
    merged.set(k, { ...i, qty: Math.min(99, (prev?.qty ?? 0) + i.qty) });
  }
  const ids = [...new Set([...merged.values()].map((i) => i.productId))];
  const products = (await Product.find({ _id: { $in: ids }, isActive: true }).lean()) as unknown as IProduct[];
  const byId = new Map(products.map((p) => [String(p._id), p]));

  const lines: PricedLine[] = [];
  const issues: CartIssue[] = [];
  for (const item of merged.values()) {
    const p = byId.get(item.productId);
    const v = p?.variants.find((x) => x.sku === item.sku);
    if (!p || !v) {
      issues.push({ ...pick(item), type: 'unavailable', message: 'This item is no longer available.' });
      continue;
    }
    if (v.stock <= 0) {
      issues.push({ ...pick(item), type: 'out_of_stock', message: `${p.title} is out of stock.` });
      continue;
    }
    const qty = Math.min(item.qty, v.stock);
    if (qty < item.qty) {
      issues.push({ ...pick(item), type: 'stock_adjusted', message: `Only ${v.stock} of ${p.title} left. Quantity reduced.` });
    }
    lines.push({
      productId: String(p._id),
      sku: v.sku,
      slug: p.slug,
      title: p.title,
      brand: p.brand,
      image: p.images[0],
      variantLabel: [v.size, v.color].filter(Boolean).join(' / '),
      unitPrice: p.price,
      qty,
      lineTotal: p.price * qty,
      stock: v.stock,
      gstRate: p.gstRate ?? 18,
    });
  }

  const subtotal = lines.reduce((n, l) => n + l.lineTotal, 0);
  let discount = 0;
  let coupon: { code: string; description?: string } | null = null;
  let couponError: string | undefined;
  if (opts.couponCode && opts.couponCode.trim() && lines.length) {
    const doc = await Coupon.findOne({ code: opts.couponCode.trim().toUpperCase() }).lean();
    const r = evaluateCoupon(doc, subtotal);
    if (r.error) couponError = r.error;
    else {
      discount = r.discount;
      coupon = { code: doc!.code, description: doc!.description };
    }
  }
  const shippingMethod = opts.shippingMethod ?? 'standard';
  const totals = computeTotals({
    lines: lines.map((l) => ({ lineTotal: l.lineTotal, gstRate: l.gstRate })),
    subtotal,
    discount,
    shippingMethod,
  });
  return {
    lines,
    issues,
    coupon,
    couponError,
    ...totals,
    shippingMethod,
    freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
    freeShippingGap: Math.max(0, FREE_SHIPPING_THRESHOLD - (subtotal - discount)),
  };
}
const pick = (i: CartItemInput) => ({ productId: i.productId, sku: i.sku });

export const asObjectId = (id: string) => new Types.ObjectId(id);
