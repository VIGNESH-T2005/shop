import { Types } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const stripeMock = vi.hoisted(() => ({
  coupons: { create: vi.fn(async () => ({ id: 'co_1' })) },
  checkout: { sessions: { create: vi.fn(async () => ({ id: 'cs_test_123', url: 'https://stripe.test/pay' })), expire: vi.fn(async () => ({})) } },
  refunds: { create: vi.fn(async () => ({ id: 're_1' })) },
  webhooks: {
    constructEvent: vi.fn((body: Buffer, sig: string) => {
      if (sig !== 'good') throw new Error('bad signature');
      return JSON.parse(body.toString());
    }),
  },
}));
vi.mock('../config/stripe', () => ({ getStripe: () => stripeMock, stripeConfigured: () => true }));

import { createApp } from '../app';
import { Coupon } from '../models/Coupon';
import { Order } from '../models/Order';
import { Product } from '../models/Product';
import { cancelOrder, fulfillPaidOrder, listMine, updateFulfillment } from '../services/order.service';
import { clearDb, indianAddress, makeProduct, startDb, stopDb } from './helpers';

const app = createApp();
const H = { 'X-Requested-With': 'shop-zone' };

async function checkoutFor(productId: string, qty = 1, extra: Record<string, unknown> = {}) {
  return request(app).post('/api/checkout/session').set(H).send({
    items: [{ productId, sku: 'SKU-1', qty }],
    shippingMethod: 'standard',
    email: 'ananya@example.com',
    shippingAddress: indianAddress,
    ...extra,
  });
}
async function placeFor(productId: string, qty: number, body: Record<string, unknown>) {
  return request(app).post('/api/checkout/place').set(H).send({
    items: [{ productId, sku: 'SKU-1', qty }],
    shippingMethod: 'standard',
    email: 'ananya@example.com',
    shippingAddress: indianAddress,
    ...body,
  });
}

describe('Stripe checkout, webhook and stock', () => {
  beforeAll(startDb);
  afterAll(stopDb);
  beforeEach(async () => {
    await clearDb();
    vi.clearAllMocks();
  });

  it('creates a pending order priced by the server and a Stripe session in INR', async () => {
    const p = await makeProduct({ price: 50000, gstRate: 12 });
    const res = await checkoutFor(String(p._id), 2);
    expect(res.status).toBe(201);
    expect(res.body.data.url).toBe('https://stripe.test/pay');
    const order = await Order.findOne();
    expect(order?.paymentStatus).toBe('pending');
    expect(order?.paymentMethod).toBe('stripe');
    expect(order?.subtotal).toBe(100000);
    expect(order?.shipping).toBe(0); // free standard shipping over ₹999
    expect(order?.total).toBe(100000); // GST is inclusive, not added on top
    expect(order?.tax).toBe(10714); // 12% extracted from ₹1,000
    expect(JSON.parse(JSON.stringify(order?.gstBreakdown))).toEqual([{ rate: 12, taxable: 89286, tax: 10714 }]);
    expect(order?.items[0].title).toBe('Test Product'); // snapshot
    expect((await Product.findById(p._id))!.variants[0].stock).toBe(5); // stock untouched until payment
    const args = stripeMock.checkout.sessions.create.mock.calls[0][0] as any;
    expect(args.line_items[0].price_data.currency).toBe('inr');
    expect(args.shipping_options[0].shipping_rate_data.fixed_amount.currency).toBe('inr');
  });
  it('refuses to check out more than is in stock', async () => {
    const p = await makeProduct();
    const res = await checkoutFor(String(p._id), 6);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('CART_CHANGED');
    expect(await Order.countDocuments()).toBe(0);
  });
  it('rejects a bad webhook signature', async () => {
    const res = await request(app).post('/api/webhooks/stripe').set('stripe-signature', 'bad').set('Content-Type', 'application/json').send('{}');
    expect(res.status).toBe(400);
  });
  it('fulfils on a verified webhook, decrements stock and counts the coupon once, even if delivered twice', async () => {
    const p = await makeProduct({ price: 50000 });
    await Coupon.create({ code: 'TEN', type: 'percent', value: 10 });
    await checkoutFor(String(p._id), 2, { couponCode: 'TEN' });
    const order = (await Order.findOne())!;
    expect(order.discount).toBe(10000);
    expect(order.shipping).toBe(4900); // discounted subtotal ₹900 < ₹999
    expect(order.total).toBe(94900);
    const event = {
      id: 'evt_1',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_test_123', payment_status: 'paid', payment_intent: 'pi_1', amount_total: order.total, metadata: { orderId: String(order._id) } } },
    };
    const send = () => request(app).post('/api/webhooks/stripe').set('stripe-signature', 'good').set('Content-Type', 'application/json').send(JSON.stringify(event));
    expect((await send()).body.result).toBe('fulfilled');
    expect((await send()).body.result).toBe('duplicate');
    expect((await Product.findById(p._id))!.variants[0].stock).toBe(3); // decremented exactly once
    expect((await Product.findById(p._id))!.totalStock).toBe(3);
    expect((await Coupon.findOne({ code: 'TEN' }))!.usedCount).toBe(1);
    const paid = (await Order.findById(order._id))!;
    expect(paid.paymentStatus).toBe('paid');
    expect(paid.fulfillmentStatus).toBe('processing');
  });
  it('never oversells: concurrent payments for the last unit leave one winner and one refund', async () => {
    const p = await makeProduct({ variants: [{ sku: 'SKU-1', stock: 1 }] });
    const mk = async (n: number) =>
      Order.create({
        orderNumber: `T-${n}`, email: `t${n}@x.com`, shippingAddress: indianAddress, shippingMethod: 'standard',
        subtotal: 50000, shipping: 4900, tax: 4286, total: 54900,
        items: [{ product: p._id, sku: 'SKU-1', title: 'Test Product', unitPrice: 50000, qty: 1 }],
      });
    const [a, b] = await Promise.all([mk(1), mk(2)]);
    const results = await Promise.all([fulfillPaidOrder(String(a._id), 'pi_a'), fulfillPaidOrder(String(b._id), 'pi_b')]);
    expect(results.sort()).toEqual(['fulfilled', 'oversold']);
    expect((await Product.findById(p._id))!.variants[0].stock).toBe(0);
    expect(stripeMock.refunds.create).toHaveBeenCalledTimes(1);
    const statuses = (await Order.find()).map((o) => o.fulfillmentStatus).sort();
    expect(statuses).toEqual(['cancelled', 'processing']);
  });
  it('cancel refunds an unshipped paid Stripe order and restocks it', async () => {
    const p = await makeProduct();
    await checkoutFor(String(p._id), 2);
    const order = (await Order.findOne())!;
    await fulfillPaidOrder(String(order._id), 'pi_1');
    expect((await Product.findById(p._id))!.variants[0].stock).toBe(3);
    const done = await cancelOrder(String(order._id), { id: 'admin', role: 'admin' });
    expect(done?.fulfillmentStatus).toBe('cancelled');
    expect(done?.paymentStatus).toBe('refunded');
    expect((await Product.findById(p._id))!.variants[0].stock).toBe(5);
    expect(stripeMock.refunds.create).toHaveBeenCalled();
  });
  it('does not allow cancelling a shipped order', async () => {
    const p = await makeProduct();
    await checkoutFor(String(p._id));
    const order = (await Order.findOne())!;
    await fulfillPaidOrder(String(order._id), 'pi_1');
    await Order.updateOne({ _id: order._id }, { fulfillmentStatus: 'shipped' });
    await expect(cancelOrder(String(order._id), { id: 'admin', role: 'admin' })).rejects.toMatchObject({ status: 409 });
  });
});

describe('demo payments, COD and idempotency', () => {
  beforeAll(startDb);
  afterAll(stopDb);
  beforeEach(async () => {
    await clearDb();
    vi.clearAllMocks();
  });

  it('places a demo UPI order, reserves stock, clears usage and is idempotent on retry', async () => {
    const p = await makeProduct({ price: 50000, gstRate: 12 });
    await Coupon.create({ code: 'TEN', type: 'percent', value: 10 });
    const body = { paymentMethod: 'upi', upiId: 'ananya@okhdfc', idempotencyKey: 'idem-key-0001', couponCode: 'TEN' };
    const first = await placeFor(String(p._id), 1, body);
    expect(first.status).toBe(201);
    expect(first.body.data.replayed).toBe(false);
    const order = first.body.data.order;
    expect(order.paymentGateway).toBe('demo');
    expect(order.paymentStatus).toBe('paid');
    expect(order.fulfillmentStatus).toBe('processing');
    expect(order.paymentReference).toContain('DEMO-UPI');
    expect(order.total).toBe(45000 + 4900); // 10% off ₹500 = ₹450 (< ₹999, so ₹49 shipping)
    expect(order.gstBreakdown.length).toBeGreaterThan(0);
    expect((await Product.findById(p._id))!.variants[0].stock).toBe(4);
    expect((await Coupon.findOne({ code: 'TEN' }))!.usedCount).toBe(1);

    const second = await placeFor(String(p._id), 1, body);
    expect(second.status).toBe(200);
    expect(second.body.data.replayed).toBe(true);
    expect(String(second.body.data.order._id)).toBe(String(order._id));
    expect(await Order.countDocuments()).toBe(1);
    expect((await Product.findById(p._id))!.variants[0].stock).toBe(4);
    expect((await Coupon.findOne({ code: 'TEN' }))!.usedCount).toBe(1);
  });
  it('validates demo payment details', async () => {
    const p = await makeProduct();
    expect((await placeFor(String(p._id), 1, { paymentMethod: 'upi', upiId: 'not-a-vpa' })).status).toBe(400);
    expect((await placeFor(String(p._id), 1, { paymentMethod: 'card' })).status).toBe(400);
    const ok = await placeFor(String(p._id), 1, { paymentMethod: 'card', cardLast4: '4242' });
    expect(ok.status).toBe(201);
    expect(ok.body.data.order.paymentReference).toContain('4242');
  });
  it('supports COD with fulfilment, simulated tracking and cash collection on delivery', async () => {
    const p = await makeProduct({ price: 50000 });
    const res = await placeFor(String(p._id), 1, { paymentMethod: 'cod' });
    expect(res.status).toBe(201);
    const order = res.body.data.order;
    expect(order.paymentMethod).toBe('cod');
    expect(order.paymentStatus).toBe('pending');
    expect(order.fulfillmentStatus).toBe('confirmed');
    expect((await Product.findById(p._id))!.variants[0].stock).toBe(4); // reserved at order time

    await updateFulfillment(String(order._id), { fulfillmentStatus: 'shipped' });
    const shipped = (await Order.findById(order._id))!;
    expect(shipped.simulatedTracking).toBe(true);
    expect(shipped.trackingNumber).toMatch(/^SZDEMO/);
    await updateFulfillment(String(order._id), { fulfillmentStatus: 'out_for_delivery' });
    const delivered = (await updateFulfillment(String(order._id), { fulfillmentStatus: 'delivered' }))!;
    expect(delivered.paymentStatus).toBe('paid');
    expect(delivered.codCollectedAt).toBeTruthy();
    await expect(cancelOrder(String(order._id), { id: 'admin', role: 'admin' })).rejects.toMatchObject({ status: 409 });
  });
  it('enforces coupon usage limits atomically at checkout', async () => {
    const p = await makeProduct({ stock: 5 });
    await Coupon.create({ code: 'ONCE', type: 'percent', value: 10, usageLimit: 1 });
    const a = await placeFor(String(p._id), 1, { paymentMethod: 'upi', upiId: 'ananya@okaxis', couponCode: 'ONCE', idempotencyKey: 'coupon-test-a1' });
    expect(a.status).toBe(201);
    const b = await placeFor(String(p._id), 1, { paymentMethod: 'upi', upiId: 'bharat@okaxis', couponCode: 'ONCE', idempotencyKey: 'coupon-test-b2' });
    expect(b.status).toBe(422);
    expect(b.body.error.code).toBe('BAD_COUPON');
    expect(await Order.countDocuments()).toBe(1);
    expect((await Product.findById(p._id))!.variants[0].stock).toBe(4);
  });
  it('cancelling a demo-paid order restocks it and marks a demo refund without calling Stripe', async () => {
    const p = await makeProduct();
    const res = await placeFor(String(p._id), 2, { paymentMethod: 'upi', upiId: 'ananya@okicici' });
    const orderId = res.body.data.order._id;
    expect((await Product.findById(p._id))!.variants[0].stock).toBe(3);
    const done = await cancelOrder(String(orderId), { id: 'admin', role: 'admin' }, 'Customer request');
    expect(done?.fulfillmentStatus).toBe('cancelled');
    expect(done?.paymentStatus).toBe('refunded');
    expect(done?.refundedCents).toBe(done?.total);
    expect((await Product.findById(p._id))!.variants[0].stock).toBe(5);
    expect(stripeMock.refunds.create).not.toHaveBeenCalled();
  });
  it('filters my orders by active, delivered and cancelled status tabs', async () => {
    const p = await makeProduct();
    const user = new Types.ObjectId();
    const mk = (n: number, fulfillmentStatus: string, paymentStatus = 'paid', paymentMethod = 'upi') =>
      Order.create({
        orderNumber: `TAB-${n}`, user, email: 'ananya@example.com', shippingAddress: indianAddress, shippingMethod: 'standard',
        subtotal: 50000, shipping: 4900, tax: 4286, total: 54900, fulfillmentStatus, paymentStatus, paymentMethod,
        items: [{ product: p._id, sku: 'SKU-1', title: 'Test Product', unitPrice: 50000, qty: 1 }],
      });
    await mk(1, 'processing');
    await mk(2, 'shipped');
    await mk(3, 'delivered');
    await mk(4, 'cancelled', 'refunded');
    await mk(5, 'pending', 'pending'); // unpaid Stripe attempt, hidden from history
    await mk(6, 'confirmed', 'pending', 'cod'); // COD order awaiting collection still belongs in history

    const all = await listMine(String(user), 1, 10);
    expect(all.meta.total).toBe(5);
    expect((await listMine(String(user), 1, 10, 'active')).items.map((o) => o.fulfillmentStatus).sort()).toEqual(['confirmed', 'processing', 'shipped']);
    expect((await listMine(String(user), 1, 10, 'delivered')).meta.total).toBe(1);
    expect((await listMine(String(user), 1, 10, 'cancelled')).items.map((o) => o.orderNumber)).toEqual(['TAB-4']);
    expect((await listMine(String(user), 1, 10, 'delivered')).items[0].orderNumber).toBe('TAB-3');
  });
  it('rejects malformed Indian addresses', async () => {
    const p = await makeProduct();
    const res = await request(app).post('/api/checkout/place').set(H).send({
      items: [{ productId: String(p._id), sku: 'SKU-1', qty: 1 }],
      shippingMethod: 'standard',
      email: 'ananya@example.com',
      shippingAddress: { ...indianAddress, postalCode: '12345', phone: '12345', state: 'Texas' },
      paymentMethod: 'cod',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
