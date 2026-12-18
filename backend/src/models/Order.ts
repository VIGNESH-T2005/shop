import { Schema, model, Types } from 'mongoose';
import { IAddress, orderAddressSchema } from './User';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded' | 'partially_refunded';
export type FulfillmentStatus = 'pending' | 'confirmed' | 'processing' | 'shipped' | 'out_for_delivery' | 'delivered' | 'cancelled';
export type PaymentMethod = 'upi' | 'card' | 'cod' | 'stripe';
export type PaymentGateway = 'demo' | 'stripe' | 'cod';

export const PAYMENT_METHODS: PaymentMethod[] = ['upi', 'card', 'cod', 'stripe'];
export const FULFILLMENT_STATUSES: FulfillmentStatus[] = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
];

export interface IGstBucket {
  rate: number;
  taxable: number;
  tax: number;
}
export interface IOrderItem {
  product: Types.ObjectId;
  sku: string;
  title: string;
  brand?: string;
  image?: string;
  variantLabel?: string;
  unitPrice: number;
  qty: number;
  gstRate: number;
}
export interface IOrder {
  _id: Types.ObjectId;
  orderNumber: string;
  user?: Types.ObjectId;
  email: string;
  items: IOrderItem[];
  shippingAddress: IAddress;
  shippingMethod: string;
  subtotal: number;
  discount: number;
  shipping: number;
  /** Total GST included in prices (never added on top). */
  tax: number;
  taxableValue: number;
  gstBreakdown: IGstBucket[];
  total: number;
  couponCode?: string;
  paymentMethod: PaymentMethod;
  paymentGateway: PaymentGateway;
  paymentStatus: PaymentStatus;
  paymentReference?: string;
  fulfillmentStatus: FulfillmentStatus;
  idempotencyKey?: string;
  stockReserved: boolean;
  stripeSessionId?: string;
  paymentIntentId?: string;
  paymentUrl?: string;
  refundedCents: number;
  paidAt?: Date;
  codCollectedAt?: Date;
  cancelledAt?: Date;
  cancelReason?: string;
  deliveredAt?: Date;
  expectedDeliveryDate?: Date;
  trackingNumber?: string;
  trackingCarrier?: string;
  simulatedTracking?: boolean;
  timeline: { status: string; note?: string; at: Date }[];
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    items: [
      {
        _id: false,
        product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
        sku: { type: String, required: true },
        title: { type: String, required: true },
        brand: String,
        image: String,
        variantLabel: String,
        unitPrice: { type: Number, required: true },
        qty: { type: Number, required: true, min: 1 },
        gstRate: { type: Number, default: 18 },
      },
    ],
    shippingAddress: { type: orderAddressSchema, required: true },
    shippingMethod: { type: String, required: true },
    subtotal: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    shipping: { type: Number, required: true },
    tax: { type: Number, required: true },
    taxableValue: { type: Number, default: 0 },
    gstBreakdown: {
      type: [{ _id: false, rate: Number, taxable: Number, tax: Number }],
      default: [],
    },
    total: { type: Number, required: true },
    couponCode: String,
    paymentMethod: { type: String, enum: PAYMENT_METHODS, default: 'stripe' },
    paymentGateway: { type: String, enum: ['demo', 'stripe', 'cod'], default: 'stripe' },
    paymentStatus: { type: String, enum: ['pending', 'paid', 'failed', 'refunded', 'partially_refunded'], default: 'pending' },
    paymentReference: String,
    fulfillmentStatus: {
      type: String,
      enum: FULFILLMENT_STATUSES,
      default: 'pending',
    },
    idempotencyKey: { type: String, unique: true, sparse: true },
    stockReserved: { type: Boolean, default: false },
    stripeSessionId: { type: String, unique: true, sparse: true },
    paymentIntentId: String,
    paymentUrl: String,
    refundedCents: { type: Number, default: 0 },
    paidAt: Date,
    codCollectedAt: Date,
    cancelledAt: Date,
    cancelReason: String,
    deliveredAt: Date,
    expectedDeliveryDate: Date,
    trackingNumber: String,
    trackingCarrier: String,
    simulatedTracking: { type: Boolean, default: false },
    timeline: [{ _id: false, status: String, note: String, at: { type: Date, default: Date.now } }],
  },
  { timestamps: true },
);
schema.index({ createdAt: -1 });
schema.index({ email: 1 });
schema.index({ user: 1, createdAt: -1 });
schema.index({ fulfillmentStatus: 1, createdAt: -1 });
schema.index({ paymentStatus: 1, fulfillmentStatus: 1 });

export const Order = model<IOrder>('Order', schema);
