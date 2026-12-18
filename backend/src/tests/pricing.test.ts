import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Coupon } from '../models/Coupon';
import { computeTotals, evaluateCoupon, priceCart, shippingCost } from '../services/pricing.service';
import { clearDb, makeProduct, startDb, stopDb } from './helpers';

describe('pure pricing', () => {
  const base = { type: 'percent' as const, value: 10, minSubtotal: 0, usedCount: 0, isActive: true };
  it('applies percent coupons with a floor and a cap', () => {
    expect(evaluateCoupon(base, 99999).discount).toBe(9999);
    expect(evaluateCoupon({ ...base, maxDiscount: 5000 }, 99999).discount).toBe(5000);
  });
  it('never discounts more than the subtotal', () => {
    expect(evaluateCoupon({ ...base, type: 'fixed', value: 50000 }, 30000).discount).toBe(30000);
  });
  it('rejects expired, exhausted, inactive and under-minimum coupons with INR messages', () => {
    expect(evaluateCoupon({ ...base, expiresAt: new Date(Date.now() - 1000) }, 50000).error).toMatch(/expired/);
    expect(evaluateCoupon({ ...base, usageLimit: 1, usedCount: 1 }, 50000).error).toMatch(/usage limit/);
    expect(evaluateCoupon({ ...base, isActive: false }, 50000).error).toBeTruthy();
    expect(evaluateCoupon({ ...base, minSubtotal: 100000 }, 50000).error).toMatch(/₹500/);
    expect(evaluateCoupon(null, 50000).error).toBeTruthy();
  });
  it('charges ₹49 standard shipping unless the order is ₹999+, and ₹149 for express', () => {
    expect(shippingCost('standard', 99899)).toBe(4900);
    expect(shippingCost('standard', 99900)).toBe(0);
    expect(shippingCost('express', 500000)).toBe(14900);
    expect(shippingCost('standard', 0)).toBe(0);
  });
  it('extracts GST from inclusive prices instead of adding it on top', () => {
    const t = computeTotals({ lines: [{ lineTotal: 118000, gstRate: 18 }], subtotal: 118000, discount: 0, shippingMethod: 'standard' });
    expect(t.shipping).toBe(0); // over ₹999
    expect(t.tax).toBe(18000);
    expect(t.taxableValue).toBe(100000);
    expect(t.total).toBe(118000); // total == subtotal, no added tax
    expect(t.gstBreakdown).toEqual([{ rate: 18, taxable: 100000, tax: 18000 }]);
  });
  it('uses each product’s own GST rate and spreads discounts proportionally', () => {
    const t = computeTotals({
      lines: [
        { lineTotal: 112000, gstRate: 12 },
        { lineTotal: 118000, gstRate: 18 },
      ],
      subtotal: 230000,
      discount: 23000,
      shippingMethod: 'standard',
    });
    expect(t.total).toBe(207000);
    expect(t.shipping).toBe(0);
    const b12 = t.gstBreakdown.find((b) => b.rate === 12)!;
    const b18 = t.gstBreakdown.find((b) => b.rate === 18)!;
    expect(b12.taxable + b12.tax).toBe(100800);
    expect(b18.taxable + b18.tax).toBe(106200);
    expect(t.taxableValue + t.tax).toBe(t.total); // every rupee is accounted for
  });
  it('charges shipping inclusive of 18% GST and adds it to the 18% bucket', () => {
    const t = computeTotals({ lines: [{ lineTotal: 50000, gstRate: 12 }], subtotal: 50000, discount: 0, shippingMethod: 'standard' });
    expect(t.shipping).toBe(4900);
    expect(t.total).toBe(54900);
    expect(t.taxableValue + t.tax).toBe(t.total);
    expect(t.gstBreakdown.map((b) => b.rate)).toEqual([12, 18]);
    const shippingBucket = t.gstBreakdown.find((b) => b.rate === 18)!;
    expect(shippingBucket.taxable + shippingBucket.tax).toBe(4900);
  });
});

describe('priceCart (server is the source of truth)', () => {
  beforeAll(startDb);
  afterAll(stopDb);
  beforeEach(clearDb);

  it('uses database prices, per-product GST and ignores anything the client claims', async () => {
    const p = await makeProduct({ price: 42000 });
    const r = await priceCart([{ productId: String(p._id), sku: 'SKU-1', qty: 2, price: 1 } as any]);
    expect(r.lines[0].unitPrice).toBe(42000);
    expect(r.lines[0].gstRate).toBe(12);
    expect(r.subtotal).toBe(84000);
    expect(r.shipping).toBe(4900); // under ₹999
    expect(r.total).toBe(88900);
    expect(r.tax).toBeGreaterThan(0);
  });
  it('clamps quantity to stock and reports it', async () => {
    const p = await makeProduct();
    const r = await priceCart([{ productId: String(p._id), sku: 'SKU-1', qty: 99 }]);
    expect(r.lines[0].qty).toBe(5);
    expect(r.issues[0].type).toBe('stock_adjusted');
  });
  it('drops unknown variants and out-of-stock lines', async () => {
    const p = await makeProduct({ variants: [{ sku: 'SKU-1', stock: 0 }] });
    const r = await priceCart([
      { productId: String(p._id), sku: 'SKU-1', qty: 1 },
      { productId: String(p._id), sku: 'NOPE', qty: 1 },
    ]);
    expect(r.lines).toHaveLength(0);
    expect(r.issues.map((i) => i.type).sort()).toEqual(['out_of_stock', 'unavailable']);
  });
  it('merges duplicate lines and applies a valid coupon', async () => {
    const p = await makeProduct({ price: 100000 });
    await Coupon.create({ code: 'TEN', type: 'percent', value: 10 });
    const r = await priceCart(
      [
        { productId: String(p._id), sku: 'SKU-1', qty: 1 },
        { productId: String(p._id), sku: 'SKU-1', qty: 1 },
      ],
      { couponCode: 'ten' },
    );
    expect(r.lines).toHaveLength(1);
    expect(r.discount).toBe(20000);
    expect(r.coupon?.code).toBe('TEN');
    expect(r.total).toBe(180000);
  });
  it('reports free shipping gap in paise', async () => {
    const p = await makeProduct({ price: 50000 });
    const r = await priceCart([{ productId: String(p._id), sku: 'SKU-1', qty: 1 }]);
    expect(r.freeShippingThreshold).toBe(99900);
    expect(r.freeShippingGap).toBe(49900);
  });
});
