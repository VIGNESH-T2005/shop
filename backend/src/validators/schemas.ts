import { z } from 'zod';
import { INDIAN_STATES, MOBILE_REGEX, PINCODE_REGEX } from '../utils/india';

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
export const idParam = z.object({ id: objectId });
export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email').max(254);
// bcrypt only uses the first 72 bytes, so cap there.
export const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(72, 'Use at most 72 characters')
  .regex(/[A-Za-z]/, 'Include at least one letter')
  .regex(/\d/, 'Include at least one number');

export const pageQuery = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

const mobileSchema = z
  .string()
  .trim()
  .regex(/^(\+91[\s-]?)?[0-9][0-9\s-]{8,13}$/, 'Enter a valid 10-digit Indian mobile number')
  .refine((v) => MOBILE_REGEX.test(v.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=[6-9]\d{9}$)/, '')), 'Enter a valid 10-digit Indian mobile number')
  .transform((v) => v.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=[6-9]\d{9}$)/, ''));

const imagePath = z
  .string()
  .trim()
  .max(600, 'Image path is too long')
  .regex(/^(\/images\/|https?:\/\/)/, 'Image must be an https URL or a /images/ path');

// ---------- auth ----------
export const registerBody = z.object({ name: z.string().trim().min(2).max(100), email: emailSchema, password: passwordSchema });
export const loginBody = z.object({ email: emailSchema, password: z.string().min(1).max(200) });
export const forgotBody = z.object({ email: emailSchema });
export const resetBody = z.object({ token: z.string().min(20).max(200), password: passwordSchema });
export const verifyBody = z.object({ token: z.string().min(20).max(200) });
export const googleBody = z.object({ credential: z.string().min(20).max(5000) });
export const changePasswordBody = z.object({ currentPassword: z.string().max(200).optional(), newPassword: passwordSchema });
export const profileBody = z.object({ name: z.string().trim().min(2).max(100) });

export const addressBody = z.object({
  label: z.string().trim().max(40).optional(),
  fullName: z.string().trim().min(2, 'Enter the full name').max(100),
  line1: z.string().trim().min(3, 'Enter house / flat and street').max(150),
  line2: z.string().trim().max(150).optional(),
  city: z.string().trim().min(2, 'Enter the city').max(80),
  state: z.enum(INDIAN_STATES, { errorMap: () => ({ message: 'Choose a valid Indian state or union territory.' }) }),
  postalCode: z.string().trim().regex(PINCODE_REGEX, 'Enter a valid 6-digit PIN code'),
  country: z.literal('IN').default('IN'),
  phone: mobileSchema,
  isDefault: z.boolean().optional(),
});

// ---------- catalog ----------
export const productQuery = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80).optional(),
  subcategory: z.string().trim().max(80).optional(),
  brand: z.string().trim().max(600).optional(), // comma-separated
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  rating: z.coerce.number().min(1).max(5).optional(),
  discount: z.coerce.number().min(0).max(95).optional(),
  inStock: z.enum(['true', 'false']).optional(),
  sort: z.enum(['relevance', 'newest', 'price_asc', 'price_desc', 'rating', 'popular', 'discount']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12),
});
export const facetsQuery = z.object({
  category: z.string().trim().max(80).optional(),
  subcategory: z.string().trim().max(80).optional(),
});
export const suggestQuery = z.object({
  q: z.string().trim().min(1).max(60),
  limit: z.coerce.number().int().min(1).max(10).default(6),
});
export const slugParam = z.object({ slug: z.string().trim().toLowerCase().max(120) });
export const idsQuery = z.object({ ids: z.string().max(4000) });

const variantBody = z.object({
  sku: z.string().trim().min(1).max(64),
  size: z.string().trim().max(40).optional(),
  color: z.string().trim().max(40).optional(),
  stock: z.number().int().min(0).max(100000),
});
const specBody = z.object({
  label: z.string().trim().min(1).max(60),
  value: z.string().trim().min(1).max(240),
});
export const productBody = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().min(10).max(5000),
  price: z.number().int().min(1),
  compareAtPrice: z.number().int().min(0).optional().nullable(),
  images: z.array(imagePath).max(10).default([]),
  category: objectId,
  subcategory: z.string().trim().toLowerCase().max(60).optional().default(''),
  brand: z.string().trim().min(1).max(80),
  variants: z.array(variantBody).min(1).max(50),
  specs: z.array(specBody).max(20).default([]),
  gstRate: z.union([z.literal(0), z.literal(5), z.literal(12), z.literal(18), z.literal(28)]).default(18),
  hsnCode: z.string().trim().max(12).optional(),
  returnDays: z.coerce.number().int().min(0).max(30).default(7),
  tags: z.array(z.string().trim().max(40)).max(20).default([]),
  isActive: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  isTrending: z.boolean().default(false),
  isBestseller: z.boolean().default(false),
  isNewArrival: z.boolean().default(false),
});
export const categoryBody = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).optional(),
  image: imagePath.optional().or(z.literal('')),
  subcategories: z
    .array(
      z.object({
        slug: z.string().trim().toLowerCase().max(60).regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers and dashes').optional(),
        name: z.string().trim().min(2).max(80),
      }),
    )
    .max(20)
    .default([]),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
});
export const reviewBody = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional(),
  body: z.string().trim().min(5).max(2000),
});

// ---------- cart & checkout ----------
export const shippingMethodEnum = z.enum(['standard', 'express']);
export const cartItem = z.object({ productId: objectId, sku: z.string().trim().min(1).max(64), qty: z.number().int().min(1).max(99) });
export const cartItems = z.array(cartItem).max(50);
export const cartPriceBody = z.object({
  items: cartItems,
  couponCode: z.string().trim().max(40).optional(),
  shippingMethod: shippingMethodEnum.default('standard'),
});
export const cartReplaceBody = z.object({ items: cartItems });
export const wishlistMergeBody = z.object({ productIds: z.array(objectId).max(200) });
export const checkoutBody = z.object({
  items: cartItems.min(1),
  couponCode: z.string().trim().max(40).optional(),
  shippingMethod: shippingMethodEnum,
  email: emailSchema,
  shippingAddress: addressBody,
});
/** Demo payment methods never touch real money; card numbers/CVVs are never accepted by the API. */
export const placeOrderBody = checkoutBody
  .extend({
    paymentMethod: z.enum(['upi', 'card', 'cod']),
    upiId: z.string().trim().max(80).optional(),
    cardLast4: z.string().regex(/^\d{4}$/, 'Enter the last 4 digits').optional(),
    idempotencyKey: z.string().trim().min(8).max(100).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.paymentMethod === 'upi' && (!v.upiId || !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(v.upiId))) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['upiId'], message: 'Enter a valid UPI ID like name@bank.' });
    }
    if (v.paymentMethod === 'card' && !v.cardLast4) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['cardLast4'], message: 'Enter the last 4 digits of the demo card.' });
    }
  });

// ---------- orders & admin ----------
export const myOrdersQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(['active', 'delivered', 'cancelled']).optional(),
});
export const orderStatusBody = z.object({
  fulfillmentStatus: z.enum(['confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered']),
  trackingNumber: z.string().trim().max(100).optional(),
  trackingCarrier: z.string().trim().max(60).optional(),
  note: z.string().trim().max(300).optional(),
});
export const cancelBody = z.object({ reason: z.string().trim().max(300).optional() });
export const refundBody = z.object({ amount: z.number().int().min(1).optional(), reason: z.string().trim().max(300).optional() });
export const lookupQuery = z.object({ sessionId: z.string().min(10).max(200) });
export const pincodeParam = z.object({ pincode: z.string().regex(PINCODE_REGEX, 'Enter a valid 6-digit PIN code') });
export const adminOrderQuery = z.object({
  ...pageQuery,
  status: z.enum(['pending', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled']).optional(),
  paymentStatus: z.enum(['pending', 'paid', 'failed', 'refunded', 'partially_refunded']).optional(),
  q: z.string().trim().max(100).optional(),
});
export const couponBody = z
  .object({
    code: z.string().trim().min(3).max(40).toUpperCase(),
    description: z.string().trim().max(200).optional(),
    type: z.enum(['percent', 'fixed']),
    value: z.number().int().min(1),
    minSubtotal: z.number().int().min(0).default(0),
    maxDiscount: z.number().int().min(1).optional(),
    expiresAt: z.coerce.date().optional(),
    usageLimit: z.number().int().min(1).optional(),
    isActive: z.boolean().default(true),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'percent' && v.value > 100) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['value'], message: 'A percentage coupon cannot exceed 100.' });
    }
  });
export const userRoleBody = z.object({ role: z.enum(['customer', 'admin']).optional(), isActive: z.boolean().optional() });
export const adminListQuery = z.object({ ...pageQuery, q: z.string().trim().max(100).optional() });
