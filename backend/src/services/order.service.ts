import crypto from 'crypto';
import mongoose, { FilterQuery, Types } from 'mongoose';
import Stripe from 'stripe';
import { env } from '../config/env';
import { getStripe } from '../config/stripe';
import { Coupon } from '../models/Coupon';
import { IOrder, Order, PaymentMethod } from '../models/Order';
import { Product } from '../models/Product';
import { ApiError } from '../utils/ApiError';
import { paginate } from '../utils/http';
import { formatINR } from '../utils/india';
import { logger } from '../utils/logger';
import { clearCart } from './cart.service';
import { mailer } from './email.service';
import { CartItemInput, ShippingMethodId, SHIPPING_METHODS, priceCart } from './pricing.service';
import { addBusinessDays, checkServiceability } from './shipping.service';

class StockError extends Error {
  constructor(
    public sku: string,
    public title?: string,
  ) {
    super(`Insufficient stock for ${sku}`);
  }
}
class CouponLimitError extends Error {}
const genOrderNumber = () => `SZ-${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

function expectedDeliveryFor(shippingAddress: { postalCode: string }, method: ShippingMethodId, now = new Date()) {
  const info = checkServiceability(shippingAddress.postalCode);
  const days = info.estimatedDays ? info.estimatedDays[method][1] : method === 'express' ? 3 : 5;
  return addBusinessDays(now, days);
}

type Priced = Awaited<ReturnType<typeof priceCart>>;
function orderFields(
  input: { userId?: string; email: string; shippingAddress: any },
  priced: Priced,
  extra: Partial<IOrder> = {},
): Record<string, any> {
  return {
    orderNumber: genOrderNumber(),
    user: input.userId,
    email: input.email,
    items: priced.lines.map((l) => ({
      product: l.productId,
      sku: l.sku,
      title: l.title,
      brand: l.brand,
      image: l.image,
      variantLabel: l.variantLabel,
      unitPrice: l.unitPrice,
      qty: l.qty,
      gstRate: l.gstRate,
    })),
    shippingAddress: input.shippingAddress,
    shippingMethod: priced.shippingMethod,
    subtotal: priced.subtotal,
    discount: priced.discount,
    shipping: priced.shipping,
    tax: priced.tax,
    taxableValue: priced.taxableValue,
    gstBreakdown: priced.gstBreakdown,
    total: priced.total,
    couponCode: priced.coupon?.code,
    expectedDeliveryDate: expectedDeliveryFor(input.shippingAddress, priced.shippingMethod),
    ...extra,
  };
}

async function priceAndValidate(input: { items: CartItemInput[]; couponCode?: string; shippingMethod: ShippingMethodId }) {
  const priced = await priceCart(input.items, { couponCode: input.couponCode, shippingMethod: input.shippingMethod });
  if (!priced.lines.length) throw new ApiError(400, 'Your cart is empty.', 'EMPTY_CART');
  if (priced.issues.length) throw new ApiError(422, priced.issues[0].message, 'CART_CHANGED', priced.issues);
  if (input.couponCode && priced.couponError) throw new ApiError(422, priced.couponError, 'BAD_COUPON');
  return priced;
}

/** Stripe Checkout (test mode) — stock is reserved when the verified webhook confirms payment. */
export async function createCheckout(input: {
  userId?: string;
  email: string;
  items: CartItemInput[];
  couponCode?: string;
  shippingMethod: ShippingMethodId;
  shippingAddress: any;
}) {
  const stripe = getStripe();
  const priced = await priceAndValidate(input);

  const order = await Order.create(
    orderFields(input, priced, {
      paymentMethod: 'stripe',
      paymentGateway: 'stripe',
      paymentStatus: 'pending',
      fulfillmentStatus: 'pending',
      timeline: [{ status: 'created', note: 'Awaiting payment', at: new Date() }],
    }),
  );

  try {
    // Item prices are GST-inclusive, so tax is not added as a separate line.
    const line_items: Stripe.Checkout.SessionCreateParams.LineItem[] = priced.lines.map((l) => ({
      quantity: l.qty,
      price_data: {
        currency: 'inr',
        unit_amount: l.unitPrice,
        product_data: {
          name: l.variantLabel ? `${l.title} (${l.variantLabel})` : l.title,
          ...(l.image && /^https?:\/\//.test(l.image) ? { images: [l.image] } : {}),
        },
      },
    }));
    let discounts: Stripe.Checkout.SessionCreateParams.Discount[] | undefined;
    if (priced.discount > 0) {
      const c = await stripe.coupons.create({
        amount_off: priced.discount,
        currency: 'inr',
        duration: 'once',
        max_redemptions: 1,
        name: priced.coupon?.code ?? 'Discount',
      });
      discounts = [{ coupon: c.id }];
    }
    const method = SHIPPING_METHODS[input.shippingMethod];
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: input.email,
      client_reference_id: String(order._id),
      line_items,
      discounts,
      shipping_options: [
        {
          shipping_rate_data: {
            type: 'fixed_amount',
            fixed_amount: { amount: priced.shipping, currency: 'inr' },
            display_name: `${method.label} (${method.eta})`,
          },
        },
      ],
      metadata: { orderId: String(order._id), orderNumber: order.orderNumber },
      payment_intent_data: { metadata: { orderId: String(order._id), orderNumber: order.orderNumber } },
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      success_url: `${env.CLIENT_URL}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${env.CLIENT_URL}/checkout?cancelled=1`,
    });
    order.stripeSessionId = session.id;
    await order.save();
    return { url: session.url!, orderNumber: order.orderNumber, orderId: String(order._id) };
  } catch (e) {
    await Order.deleteOne({ _id: order._id });
    throw e;
  }
}

/**
 * Demo checkout: UPI (demo), Card (demo) or Cash on Delivery.
 * No real money moves for UPI/Card; orders are tagged paymentGateway: 'demo' so the UI can say so.
 * Stock and coupon usage are reserved atomically in a transaction so two shoppers can never buy the last unit.
 */
export async function placeOrder(input: {
  userId?: string;
  email: string;
  items: CartItemInput[];
  couponCode?: string;
  shippingMethod: ShippingMethodId;
  shippingAddress: any;
  paymentMethod: 'upi' | 'card' | 'cod';
  upiId?: string;
  cardLast4?: string;
  idempotencyKey?: string;
}) {
  const email = input.email.toLowerCase();
  const replay = async () => {
    if (!input.idempotencyKey) return null;
    const existing = await Order.findOne({ idempotencyKey: input.idempotencyKey });
    if (!existing) return null;
    const sameOwner = (input.userId && String(existing.user) === input.userId) || existing.email === email;
    if (!sameOwner) throw new ApiError(409, 'This request key has already been used.', 'CONFLICT');
    return existing;
  };
  const existing = await replay();
  if (existing) return { order: existing, replayed: true };

  const priced = await priceAndValidate(input);
  const now = new Date();

  let paymentFields: Partial<IOrder>;
  if (input.paymentMethod === 'cod') {
    paymentFields = {
      paymentMethod: 'cod',
      paymentGateway: 'cod',
      paymentStatus: 'pending',
      fulfillmentStatus: 'confirmed',
      timeline: [{ status: 'placed', note: 'Order placed — Cash on Delivery', at: now }],
    };
  } else {
    const reference =
      input.paymentMethod === 'upi'
        ? `DEMO-UPI-${input.upiId}`
        : `DEMO-CARD-****${input.cardLast4}`;
    const note =
      input.paymentMethod === 'upi'
        ? 'Payment received via UPI (demo payment — no real money moved)'
        : `Payment received via card ending ${input.cardLast4} (demo payment — no real money moved)`;
    paymentFields = {
      paymentMethod: input.paymentMethod as PaymentMethod,
      paymentGateway: 'demo',
      paymentStatus: 'paid',
      fulfillmentStatus: 'processing',
      paidAt: now,
      paymentReference: reference,
      timeline: [
        { status: 'placed', note: 'Order placed', at: now },
        { status: 'paid', note, at: now },
      ],
    };
  }

  const doc = orderFields(input, priced, {
    ...paymentFields,
    stockReserved: true,
    ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
  });

  const session = await mongoose.startSession();
  let order: IOrder | null = null;
  try {
    await session.withTransaction(async () => {
      for (const line of priced.lines) {
        const r = await Product.updateOne(
          { _id: line.productId, variants: { $elemMatch: { sku: line.sku, stock: { $gte: line.qty } } } },
          { $inc: { 'variants.$.stock': -line.qty, totalStock: -line.qty, soldCount: line.qty } },
          { session },
        );
        if (r.modifiedCount !== 1) throw new StockError(line.sku, line.title);
      }
      if (doc.couponCode) {
        const c = await Coupon.findOneAndUpdate(
          {
            code: doc.couponCode,
            $or: [{ usageLimit: { $exists: false } }, { usageLimit: null }, { $expr: { $lt: ['$usedCount', '$usageLimit'] } }],
          },
          { $inc: { usedCount: 1 } },
          { session, new: true },
        );
        if (!c) throw new CouponLimitError();
      }
      const [created] = await Order.create([doc], { session });
      order = created;
    });
  } catch (e: any) {
    if (e instanceof StockError) {
      throw new ApiError(409, `${e.title ?? 'An item'} just went out of stock. Please update your cart and try again.`, 'OUT_OF_STOCK');
    }
    if (e instanceof CouponLimitError) {
      throw new ApiError(422, 'That coupon has reached its usage limit.', 'BAD_COUPON');
    }
    if (e?.code === 11000 && input.idempotencyKey) {
      const raced = await replay();
      if (raced) return { order: raced, replayed: true };
    }
    throw e;
  } finally {
    await session.endSession();
  }

  if (!order) throw new ApiError(500, 'Could not place the order. Please try again.', 'ORDER_FAILED');
  const placed: IOrder = order;
  if (input.userId) await clearCart(input.userId);
  void mailer.orderConfirmation(placed);
  return { order: placed, replayed: false };
}

/**
 * Idempotent fulfilment for Stripe payments. The conditional update (paymentStatus: 'pending' -> 'paid') is the gate:
 * only one webhook delivery can pass it. Stock is decremented with conditional updates inside the same
 * transaction, so an oversell aborts everything and the customer is refunded.
 */
export async function fulfillPaidOrder(orderId: string, paymentIntentId?: string, amountTotal?: number) {
  const session = await mongoose.startSession();
  type Outcome = 'fulfilled' | 'duplicate' | 'oversold';
  const state = { outcome: 'duplicate' as Outcome, order: null as IOrder | null };
  try {
    await session.withTransaction(async () => {
      state.outcome = 'duplicate';
      const order = await Order.findOneAndUpdate(
        { _id: orderId, paymentStatus: 'pending', fulfillmentStatus: 'pending' },
        {
          $set: { paymentStatus: 'paid', fulfillmentStatus: 'processing', paymentIntentId, paidAt: new Date(), stockReserved: true },
          $push: { timeline: { status: 'paid', note: 'Payment received', at: new Date() } },
        },
        { new: true, session },
      );
      if (!order) return;
      if (amountTotal !== undefined && amountTotal !== order.total) {
        logger.error(`Order ${order.orderNumber}: Stripe total ${amountTotal} differs from order total ${order.total}`);
      }
      for (const item of order.items) {
        const r = await Product.updateOne(
          { _id: item.product, variants: { $elemMatch: { sku: item.sku, stock: { $gte: item.qty } } } },
          { $inc: { 'variants.$.stock': -item.qty, totalStock: -item.qty, soldCount: item.qty } },
          { session },
        );
        if (r.modifiedCount !== 1) throw new StockError(item.sku, item.title);
      }
      if (order.couponCode) await Coupon.updateOne({ code: order.couponCode }, { $inc: { usedCount: 1 } }, { session });
      state.order = order;
      state.outcome = 'fulfilled';
    });
  } catch (e) {
    if (e instanceof StockError) state.outcome = 'oversold';
    else throw e;
  } finally {
    await session.endSession();
  }

  if (state.outcome === 'fulfilled' && state.order) {
    const o = state.order;
    if (o.user) await clearCart(String(o.user));
    void mailer.orderConfirmation(o);
  }
  if (state.outcome === 'oversold') await refundOversold(orderId, paymentIntentId);
  return state.outcome;
}

async function refundOversold(orderId: string, paymentIntentId?: string) {
  const order = await Order.findById(orderId);
  if (!order) return;
  try {
    if (paymentIntentId) await getStripe().refunds.create({ payment_intent: paymentIntentId }, { idempotencyKey: `oversold-${orderId}` });
  } catch (e) {
    logger.error(`Automatic refund failed for ${order.orderNumber}; refund it manually in Stripe.`, (e as Error).message);
  }
  await Order.updateOne(
    { _id: orderId },
    {
      $set: { paymentStatus: 'refunded', fulfillmentStatus: 'cancelled', refundedCents: order.total, paymentIntentId, cancelledAt: new Date(), stockReserved: false },
      $push: { timeline: { status: 'cancelled', note: 'An item sold out while paying. The payment was refunded.', at: new Date() } },
    },
  );
  void mailer.refunded(order, order.total);
}

export async function expireOrder(orderId: string) {
  await Order.updateOne(
    { _id: orderId, paymentStatus: 'pending', fulfillmentStatus: 'pending' },
    {
      $set: { fulfillmentStatus: 'cancelled', paymentStatus: 'failed', cancelledAt: new Date(), cancelReason: 'Checkout expired' },
      $push: { timeline: { status: 'cancelled', note: 'Checkout expired', at: new Date() } },
    },
  );
}

async function restock(order: IOrder) {
  for (const i of order.items) {
    await Product.updateOne(
      { _id: i.product, 'variants.sku': i.sku },
      { $inc: { 'variants.$.stock': i.qty, totalStock: i.qty, soldCount: -i.qty } },
    );
  }
}

export async function cancelOrder(orderId: string, actor: { id: string; role: string }, reason?: string) {
  const order = await Order.findById(orderId);
  if (!order || (actor.role !== 'admin' && String(order.user) !== actor.id)) throw new ApiError(404, 'Order not found.', 'NOT_FOUND');
  if (!['pending', 'confirmed', 'processing'].includes(order.fulfillmentStatus)) {
    throw new ApiError(
      409,
      order.fulfillmentStatus === 'cancelled' ? 'This order is already cancelled.' : 'This order has already shipped and cannot be cancelled.',
      'NOT_CANCELLABLE',
    );
  }
  const gate = await Order.findOneAndUpdate(
    { _id: orderId, fulfillmentStatus: order.fulfillmentStatus },
    { $set: { fulfillmentStatus: 'cancelled' } },
    { new: true },
  );
  if (!gate) throw new ApiError(409, 'This order just changed. Refresh and try again.', 'CONFLICT');

  const wasPaid = order.paymentStatus === 'paid';
  try {
    if (order.paymentGateway === 'stripe') {
      const remaining = order.total - (order.refundedCents ?? 0);
      if (wasPaid && remaining > 0 && order.paymentIntentId) {
        await getStripe().refunds.create({ payment_intent: order.paymentIntentId, amount: remaining }, { idempotencyKey: `cancel-${orderId}` });
      }
      if (!wasPaid && order.stripeSessionId) await getStripe().checkout.sessions.expire(order.stripeSessionId).catch(() => undefined);
    }
  } catch (e) {
    await Order.updateOne({ _id: orderId }, { $set: { fulfillmentStatus: order.fulfillmentStatus } }); // undo the gate
    throw e;
  }

  if (order.stockReserved) await restock(order);
  const update: Record<string, unknown> = { cancelledAt: new Date() };
  if (reason) update.cancelReason = reason;
  if (wasPaid) {
    update.paymentStatus = 'refunded';
    update.refundedCents = order.total;
  }
  const note = reason || (actor.role === 'admin' ? 'Cancelled by store' : 'Cancelled by customer');
  const done = await Order.findByIdAndUpdate(
    orderId,
    { $set: update, $push: { timeline: { status: 'cancelled', note, at: new Date() } } },
    { new: true },
  );
  if (wasPaid) void mailer.refunded(order, order.total - (order.refundedCents ?? 0));
  return done;
}

export async function refundOrder(orderId: string, amount?: number, reason?: string) {
  const order = await Order.findById(orderId);
  if (!order) throw new ApiError(404, 'Order not found.', 'NOT_FOUND');
  if (!['paid', 'partially_refunded'].includes(order.paymentStatus)) {
    throw new ApiError(409, 'This order has no payment to refund.', 'NOT_REFUNDABLE');
  }
  const remaining = order.total - (order.refundedCents ?? 0);
  const refundAmount = amount ?? remaining;
  if (refundAmount < 1 || refundAmount > remaining) {
    throw new ApiError(400, `Refund must be between ${formatINR(1)} and ${formatINR(remaining)}.`, 'BAD_AMOUNT');
  }
  if (order.paymentGateway === 'stripe') {
    if (!order.paymentIntentId) throw new ApiError(409, 'This Stripe order has no payment reference to refund.', 'NOT_REFUNDABLE');
    await getStripe().refunds.create(
      { payment_intent: order.paymentIntentId, amount: refundAmount },
      { idempotencyKey: `refund-${orderId}-${order.refundedCents}-${refundAmount}` },
    );
  }
  const full = refundAmount === remaining;
  const restockNow = full && Boolean(order.stockReserved) && ['pending', 'confirmed', 'processing'].includes(order.fulfillmentStatus);
  const label = order.paymentGateway === 'demo' ? ' (demo refund)' : order.paymentGateway === 'cod' ? ' (offline refund)' : '';
  const updated = await Order.findByIdAndUpdate(
    orderId,
    {
      $inc: { refundedCents: refundAmount },
      $set: {
        paymentStatus: full ? 'refunded' : 'partially_refunded',
        ...(restockNow ? { fulfillmentStatus: 'cancelled', cancelledAt: new Date(), ...(reason ? { cancelReason: reason } : {}) } : {}),
      },
      $push: { timeline: { status: 'refunded', note: `Refunded ${formatINR(refundAmount)}${label}`, at: new Date() } },
    },
    { new: true },
  );
  if (restockNow) await restock(order);
  void mailer.refunded(order, refundAmount);
  return updated;
}

const FLOW = ['pending', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered'];
export async function updateFulfillment(orderId: string, input: { fulfillmentStatus: string; trackingNumber?: string; trackingCarrier?: string; note?: string }) {
  const order = await Order.findById(orderId);
  if (!order) throw new ApiError(404, 'Order not found.', 'NOT_FOUND');
  const payable = ['paid', 'partially_refunded'].includes(order.paymentStatus) || (order.paymentMethod === 'cod' && order.paymentStatus === 'pending');
  if (!payable) throw new ApiError(409, 'Only paid or Cash on Delivery orders can be fulfilled.', 'NOT_PAID');
  const cur = FLOW.indexOf(order.fulfillmentStatus);
  const next = FLOW.indexOf(input.fulfillmentStatus);
  if (cur === -1) throw new ApiError(409, `A ${order.fulfillmentStatus} order cannot be updated.`, 'BAD_TRANSITION');
  if (next < cur) throw new ApiError(409, 'Orders cannot move backwards.', 'BAD_TRANSITION');

  const update: Record<string, any> = { fulfillmentStatus: input.fulfillmentStatus };
  if (input.trackingNumber) update.trackingNumber = input.trackingNumber;
  if (input.trackingCarrier) update.trackingCarrier = input.trackingCarrier;
  if (input.fulfillmentStatus === 'shipped' || input.fulfillmentStatus === 'out_for_delivery') {
    if (input.trackingCarrier) {
      update.simulatedTracking = false;
    } else {
      update.simulatedTracking = true;
      if (!input.trackingNumber && !order.trackingNumber) {
        update.trackingNumber = `SZDEMO${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      }
    }
  }
  const timeline: { status: string; note?: string; at: Date }[] = [{ status: input.fulfillmentStatus, note: input.note, at: new Date() }];
  if (input.fulfillmentStatus === 'delivered') {
    update.deliveredAt = new Date();
    if (order.paymentMethod === 'cod' && order.paymentStatus === 'pending') {
      update.paymentStatus = 'paid';
      update.paidAt = new Date();
      update.codCollectedAt = new Date();
      timeline.push({ status: 'paid', note: 'Cash collected on delivery', at: new Date() });
    }
  }
  const updated = await Order.findByIdAndUpdate(
    orderId,
    { $set: update, $push: { timeline: { $each: timeline } } },
    { new: true },
  );
  if (input.fulfillmentStatus === 'shipped' && order.fulfillmentStatus !== 'shipped' && updated) void mailer.shipped(updated);
  return updated;
}

export async function listMine(userId: string, page: number, limit: number, status?: 'active' | 'delivered' | 'cancelled') {
  const filter: FilterQuery<IOrder> = {
    user: userId,
    $or: [{ paymentStatus: { $ne: 'pending' } }, { paymentMethod: 'cod' }],
  };
  if (status === 'active') {
    filter.fulfillmentStatus = { $in: ['pending', 'confirmed', 'processing', 'shipped', 'out_for_delivery'] };
  } else if (status === 'delivered') {
    filter.fulfillmentStatus = 'delivered';
  } else if (status === 'cancelled') {
    filter.fulfillmentStatus = 'cancelled';
  }
  const [items, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Order.countDocuments(filter),
  ]);
  return { items, meta: paginate(page, limit, total) };
}
export async function getForUser(orderId: string, actor: { id: string; role: string }) {
  const order = await Order.findById(orderId).lean();
  if (!order || (actor.role !== 'admin' && String(order.user) !== actor.id)) throw new ApiError(404, 'Order not found.', 'NOT_FOUND');
  return order;
}
export async function getBySession(sessionId: string) {
  const order = await Order.findOne({ stripeSessionId: sessionId })
    .select('-user -idempotencyKey -paymentIntentId -stripeSessionId -refundedCents -stockReserved')
    .lean();
  if (!order) throw new ApiError(404, 'Order not found.', 'NOT_FOUND');
  return order;
}
export async function adminListOrders(p: { page: number; limit: number; status?: string; paymentStatus?: string; q?: string }) {
  const filter: FilterQuery<IOrder> = {};
  if (p.status) filter.fulfillmentStatus = p.status as any;
  if (p.paymentStatus) filter.paymentStatus = p.paymentStatus as any;
  if (p.q) {
    const rx = { $regex: p.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    filter.$or = [{ orderNumber: rx }, { email: rx }];
  }
  const [items, total] = await Promise.all([
    Order.find(filter).populate('user', 'name email').sort({ createdAt: -1 }).skip((p.page - 1) * p.limit).limit(p.limit).lean(),
    Order.countDocuments(filter),
  ]);
  return { items, meta: paginate(p.page, p.limit, total) };
}

/** Webhook entry points */
export async function handleStripeEvent(event: Stripe.Event) {
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const s = event.data.object as Stripe.Checkout.Session;
      if (s.payment_status !== 'paid') return 'ignored';
      const id = s.metadata?.orderId;
      if (!id || !Types.ObjectId.isValid(id)) return 'ignored';
      return fulfillPaidOrder(id, typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id, s.amount_total ?? undefined);
    }
    case 'payment_intent.succeeded': {
      const pi = event.data.object as Stripe.PaymentIntent;
      const id = pi.metadata?.orderId;
      if (!id || !Types.ObjectId.isValid(id)) return 'ignored';
      return fulfillPaidOrder(id, pi.id, pi.amount_received);
    }
    case 'checkout.session.expired': {
      const id = (event.data.object as Stripe.Checkout.Session).metadata?.orderId;
      if (id && Types.ObjectId.isValid(id)) await expireOrder(id);
      return 'expired';
    }
    default:
      return 'ignored';
  }
}
