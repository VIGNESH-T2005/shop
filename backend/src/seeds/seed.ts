/**
 * Idempotent seed for ShopZone.
 *
 * - Upserts 8 categories, 100 real-photo products, 300 reviews, 4 coupons, demo customers and demo orders.
 * - Safe to run repeatedly: every write is keyed by a natural key (slug, email, code, orderNumber, product+user).
 * - Demo orders are only inserted once ($setOnInsert), so status changes made in the admin panel survive reseeds.
 * - Product photos are served from frontend/public/images/products (copied by backend/scripts/download-images.mjs).
 */
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { connectDB } from '../config/db';
import { env } from '../config/env';
import { Category } from '../models/Category';
import { Coupon } from '../models/Coupon';
import { Order } from '../models/Order';
import { Product } from '../models/Product';
import { Review } from '../models/Review';
import { User } from '../models/User';
import { evaluateCoupon, computeTotals } from '../services/pricing.service';
import { addBusinessDays } from '../services/shipping.service';

function loadCatalog() {
  const candidates = [
    path.join(__dirname, 'data', 'catalog.json'),
    path.join(process.cwd(), 'src', 'seeds', 'data', 'catalog.json'),
    path.join(process.cwd(), 'dist', 'seeds', 'data', 'catalog.json'),
  ];
  for (const p of candidates) if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
  throw new Error('catalog.json not found. Run `node scripts/build-catalog.mjs` first.');
}
const catalog = loadCatalog();

const stripUndefined = <T extends Record<string, any>>(obj: T): T => {
  for (const k of Object.keys(obj)) if (obj[k] === undefined) delete obj[k];
  return obj;
};
const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 3600 * 1000);
const daysFromNow = (n: number) => new Date(Date.now() + n * 24 * 3600 * 1000);

const CUSTOMER_PASSWORD = 'Customer@123';
const FALLBACK_ADMIN_PASSWORD = 'ShopZone@Admin123';

const CUSTOMERS = [
  {
    name: 'Ananya Iyer',
    email: 'customer@shopzone.in',
    addresses: [
      { label: 'Home', fullName: 'Ananya Iyer', line1: '12, Kasturi Estate, 3rd Cross Street, Alwarpet', line2: 'Near Luz Corner', city: 'Chennai', state: 'Tamil Nadu', postalCode: '600018', country: 'IN', phone: '9840012345', isDefault: true },
      { label: 'Work', fullName: 'Ananya Iyer', line1: '4th Floor, Olympia Cyberspace, Guindy', city: 'Chennai', state: 'Tamil Nadu', postalCode: '600032', country: 'IN', phone: '9840012345', isDefault: false },
    ],
  },
  {
    name: 'Priya Sharma',
    email: 'priya.sharma@example.in',
    addresses: [{ label: 'Home', fullName: 'Priya Sharma', line1: '221, 4th Block, Koramangala', line2: '80 Feet Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560034', country: 'IN', phone: '9880123456', isDefault: true }],
  },
  {
    name: 'Arjun Reddy',
    email: 'arjun.reddy@example.in',
    addresses: [{ label: 'Home', fullName: 'Arjun Reddy', line1: 'Flat 302, Lake View Residency, Banjara Hills', city: 'Hyderabad', state: 'Telangana', postalCode: '500034', country: 'IN', phone: '9849012345', isDefault: true }],
  },
  {
    name: 'Rohan Mehta',
    email: 'rohan.mehta@example.in',
    addresses: [{ label: 'Home', fullName: 'Rohan Mehta', line1: 'B-704, Sea Breeze Apartments, Bandra West', line2: 'Pali Hill Road', city: 'Mumbai', state: 'Maharashtra', postalCode: '400050', country: 'IN', phone: '9820012345', isDefault: true }],
  },
  {
    name: 'Kavya Nair',
    email: 'kavya.nair@example.in',
    addresses: [{ label: 'Home', fullName: 'Kavya Nair', line1: '18, Race Course Road', line2: 'Opp. Thomas Park', city: 'Coimbatore', state: 'Tamil Nadu', postalCode: '641018', country: 'IN', phone: '9842012345', isDefault: true }],
  },
  {
    name: 'Aditya Verma',
    email: 'aditya.verma@example.in',
    addresses: [{ label: 'Home', fullName: 'Aditya Verma', line1: 'C-14, Hauz Khas Enclave', city: 'New Delhi', state: 'Delhi', postalCode: '110016', country: 'IN', phone: '9810012345', isDefault: true }],
  },
  {
    name: 'Meera Krishnan',
    email: 'meera.krishnan@example.in',
    addresses: [{ label: 'Home', fullName: 'Meera Krishnan', line1: '7, Venkatanarayana Road, T. Nagar', city: 'Chennai', state: 'Tamil Nadu', postalCode: '600017', country: 'IN', phone: '9841012345', isDefault: true }],
  },
  {
    name: 'Sana Sheikh',
    email: 'sana.sheikh@example.in',
    addresses: [{ label: 'Home', fullName: 'Sana Sheikh', line1: '5-9-22, Road No. 2, Banjara Hills', city: 'Hyderabad', state: 'Telangana', postalCode: '500034', country: 'IN', phone: '9848012345', isDefault: true }],
  },
];

interface OrderItemSpec {
  slug: string;
  qty: number;
  size?: string;
  color?: string;
}
type MockStatus = 'confirmed' | 'processing' | 'shipped' | 'out_for_delivery' | 'delivered' | 'cancelled';
interface MockOrder {
  n: number;
  email: string;
  daysAgo: number;
  status: MockStatus;
  method: 'upi' | 'card' | 'cod';
  items: OrderItemSpec[];
  couponCode?: string;
  cancelReason?: string;
}

const DEMO_ORDERS: MockOrder[] = [
  { n: 1001, email: 'customer@shopzone.in', daysAgo: 26, status: 'delivered', method: 'upi', couponCode: 'WELCOME10', items: [{ slug: 'blue-and-black-check-cotton-shirt', qty: 1, size: 'S' }, { slug: 'rasa-velvet-matte-lipstick-classic-red', qty: 2 }] },
  { n: 1002, email: 'priya.sharma@example.in', daysAgo: 24, status: 'delivered', method: 'card', items: [{ slug: 'apple-airpods-2nd-gen', qty: 1 }, { slug: 'apple-20w-usb-c-power-adapter', qty: 1 }] },
  { n: 1003, email: 'arjun.reddy@example.in', daysAgo: 21, status: 'delivered', method: 'cod', items: [{ slug: 'khelo-match-football-size-5', qty: 1 }, { slug: 'khelo-tennis-balls-pack-of-3', qty: 1 }] },
  { n: 1004, email: 'rohan.mehta@example.in', daysAgo: 18, status: 'delivered', method: 'upi', items: [{ slug: 'puma-future-rider-trainers', qty: 1, size: 'UK 7' }, { slug: 'samay-brown-leather-belt-watch', qty: 1 }] },
  { n: 1005, email: 'kavya.nair@example.in', daysAgo: 15, status: 'delivered', method: 'card', items: [{ slug: 'rasoi-500w-blender-with-blender-jar', qty: 1 }, { slug: 'insulated-lunch-box-with-3-containers', qty: 1 }] },
  { n: 1006, email: 'aditya.verma@example.in', daysAgo: 12, status: 'delivered', method: 'upi', items: [{ slug: 'realme-c35', qty: 1, size: '64GB' }, { slug: 'beej-raw-forest-honey-500g', qty: 1 }] },
  { n: 1007, email: 'customer@shopzone.in', daysAgo: 10, status: 'delivered', method: 'card', items: [{ slug: 'apple-iphone-13-pro', qty: 1, size: '128GB' }] },
  { n: 1008, email: 'meera.krishnan@example.in', daysAgo: 9, status: 'out_for_delivery', method: 'upi', items: [{ slug: 'blue-tote-handbag', qty: 1 }, { slug: 'rang-classic-black-wayfarer-sunglasses', qty: 1 }] },
  { n: 1009, email: 'sana.sheikh@example.in', daysAgo: 7, status: 'shipped', method: 'cod', items: [{ slug: 'pampi-casual-loafers', qty: 1, size: 'UK 5' }, { slug: 'short-sleeve-resort-shirt', qty: 1, size: 'M' }] },
  { n: 1010, email: 'customer@shopzone.in', daysAgo: 5, status: 'processing', method: 'card', items: [{ slug: 'dior-jadore-eau-de-parfum-100ml', qty: 1 }] },
  { n: 1011, email: 'priya.sharma@example.in', daysAgo: 4, status: 'processing', method: 'cod', items: [{ slug: 'carbon-steel-kadhai-wok', qty: 1 }, { slug: 'acacia-wood-chopping-board', qty: 1 }] },
  { n: 1012, email: 'arjun.reddy@example.in', daysAgo: 3, status: 'confirmed', method: 'cod', items: [{ slug: 'khelo-kashmir-willow-cricket-bat', qty: 1, size: 'Full Size (SH)' }, { slug: 'khelo-leather-cricket-ball-red', qty: 2 }] },
  { n: 1013, email: 'rohan.mehta@example.in', daysAgo: 2, status: 'confirmed', method: 'upi', couponCode: 'FIRST100', items: [{ slug: 'nescafe-classic-instant-coffee-200g', qty: 2 }, { slug: 'bharat-pantry-basmati-rice-5kg', qty: 1 }] },
  { n: 1014, email: 'kavya.nair@example.in', daysAgo: 6, status: 'cancelled', method: 'upi', cancelReason: 'Customer changed their mind', items: [{ slug: 'black-sequinned-evening-gown', qty: 1, size: 'S' }] },
  { n: 1015, email: 'aditya.verma@example.in', daysAgo: 4, status: 'cancelled', method: 'cod', cancelReason: 'Order could not be delivered', items: [{ slug: 'golden-embellished-heels', qty: 1, size: 'UK 5' }] },
  { n: 1016, email: 'meera.krishnan@example.in', daysAgo: 1, status: 'confirmed', method: 'upi', items: [{ slug: 'girls-sunny-day-summer-dress', qty: 1, size: '4-5Y' }, { slug: 'oversized-graphic-cotton-tee', qty: 1, size: 'M' }] },
  { n: 1017, email: 'sana.sheikh@example.in', daysAgo: 1.5, status: 'delivered', method: 'upi', items: [{ slug: 'essence-lash-princess-volume-mascara', qty: 1 }, { slug: 'olay-ultra-moisture-shea-butter-body-wash', qty: 1 }] },
  { n: 1018, email: 'customer@shopzone.in', daysAgo: 0.2, status: 'confirmed', method: 'upi', items: [{ slug: 'tara-green-crystal-drop-earrings', qty: 1 }, { slug: 'khelo-feather-shuttlecocks-pack-of-10', qty: 1 }] },
];

const COUPONS = [
  { code: 'WELCOME10', description: '10% off your first order, up to ₹300', type: 'percent' as const, value: 10, minSubtotal: 0, maxDiscount: 30000, expiresAt: daysFromNow(120) },
  { code: 'SAVE500', description: 'Flat ₹500 off on orders above ₹2,999', type: 'fixed' as const, value: 50000, minSubtotal: 299900, expiresAt: daysFromNow(120) },
  { code: 'FESTIVE15', description: '15% off festive picks, up to ₹1,500', type: 'percent' as const, value: 15, minSubtotal: 199900, maxDiscount: 150000, usageLimit: 500, expiresAt: daysFromNow(60) },
  { code: 'FIRST100', description: 'Flat ₹100 off on orders above ₹499', type: 'fixed' as const, value: 10000, minSubtotal: 49900, expiresAt: daysFromNow(120) },
];

async function main() {
  await connectDB();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));

  // ---------- categories ----------
  for (const c of catalog.categories) {
    await Category.updateOne(
      { slug: c.slug },
      { $set: { name: c.name, description: c.description, image: c.image, subcategories: c.subcategories, sortOrder: c.sortOrder, isActive: true } },
      { upsert: true },
    );
  }
  const catDocs = await Category.find({ slug: { $in: catalog.categories.map((c: any) => c.slug) } }).lean();
  const catBySlug = new Map(catDocs.map((c) => [c.slug, c]));

  // ---------- products ----------
  const productOps = catalog.products.map((p: any) => {
    const variants = p.variants.map((v: any) => stripUndefined({ sku: v.sku, size: v.size, color: v.color, stock: v.stock }));
    const totalStock = variants.reduce((n: number, v: any) => n + v.stock, 0);
    const set = stripUndefined({
      title: p.title,
      description: p.description,
      price: p.price,
      compareAtPrice: p.compareAtPrice,
      discountPercent: p.discountPercent,
      images: p.images,
      category: catBySlug.get(p.category)!._id,
      subcategory: p.subcategory ?? '',
      brand: p.brand,
      variants,
      specs: p.specs ?? [],
      gstRate: p.gstRate,
      hsnCode: p.hsnCode,
      returnDays: p.returnDays,
      ratingAverage: p.ratingAverage,
      ratingCount: p.ratingCount,
      tags: p.tags ?? [],
      isActive: true,
      isFeatured: Boolean(p.isFeatured),
      isTrending: Boolean(p.isTrending),
      isBestseller: Boolean(p.isBestseller),
      isNewArrival: Boolean(p.isNewArrival),
      isDemoData: true,
      totalStock,
      soldCount: p.soldCount ?? 0,
    });
    return { updateOne: { filter: { slug: p.slug }, update: { $set: set }, upsert: true } };
  });
  await Product.bulkWrite(productOps as any);

  const productDocs = await Product.find({ slug: { $in: catalog.products.map((p: any) => p.slug) } }).lean();
  const prodBySlug = new Map(productDocs.map((p) => [p.slug, p]));

  // Remove legacy demo data from the original starter seed (Audio/Wearables/Home/Bags/Footwear/Desk).
  const legacySlugs = ['audio', 'wearables', 'home', 'bags', 'footwear', 'desk'];
  const newSlugs = new Set<string>(catalog.products.map((p: any) => p.slug));
  const legacyCats = await Category.find({ slug: { $in: legacySlugs } }).select('_id slug').lean();
  if (legacyCats.length) {
    const legacyIds = legacyCats.map((c) => c._id);
    const legacyProducts = await Product.find({ category: { $in: legacyIds }, slug: { $nin: [...newSlugs] } }).select('_id').lean();
    if (legacyProducts.length) {
      await Review.deleteMany({ product: { $in: legacyProducts.map((p) => p._id) } });
      await Product.deleteMany({ _id: { $in: legacyProducts.map((p) => p._id) } });
    }
    await Category.deleteMany({ _id: { $in: legacyCats.filter((c) => !catBySlug.has(c.slug)).map((c) => c._id) } });
  }
  await Coupon.deleteMany({ code: { $in: ['SAVE20', 'BIGSPENDER'] } });

  // ---------- coupons ----------
  for (const c of COUPONS) {
    const { code, ...rest } = c;
    await Coupon.updateOne({ code }, { $set: rest, $setOnInsert: { code, usedCount: 0 } }, { upsert: true });
  }

  // ---------- users ----------
  const adminPassword = env.ADMIN_PASSWORD ?? FALLBACK_ADMIN_PASSWORD;
  await User.updateOne(
    { email: env.ADMIN_EMAIL },
    {
      $set: {
        name: 'ShopZone Admin',
        email: env.ADMIN_EMAIL,
        passwordHash: await bcrypt.hash(adminPassword, 12),
        role: 'admin',
        emailVerified: true,
        isActive: true,
      },
    },
    { upsert: true },
  );

  const customerHash = await bcrypt.hash(CUSTOMER_PASSWORD, 12);
  for (const [idx, c] of CUSTOMERS.entries()) {
    const wishlist =
      idx === 0
        ? ['blue-tote-handbag', 'dior-jadore-eau-de-parfum-100ml', 'nike-air-jordan-1-retro-high-red-and-black', 'warm-glow-table-lamp']
            .map((s) => prodBySlug.get(s)?._id)
            .filter(Boolean)
        : [];
    await User.updateOne(
      { email: c.email },
      {
        $set: {
          name: c.name,
          email: c.email,
          passwordHash: customerHash,
          role: 'customer',
          emailVerified: true,
          isActive: true,
          addresses: c.addresses,
          wishlist,
        },
      },
      { upsert: true },
    );
  }
  const customerDocs = await User.find({ email: { $in: CUSTOMERS.map((c) => c.email) } }).lean();
  const custByEmail = new Map(customerDocs.map((u) => [u.email, u]));

  // ---------- reviews ----------
  const reviewsBySlug = new Map<string, any[]>();
  for (const r of catalog.reviews) {
    const list = reviewsBySlug.get(r.productSlug) ?? [];
    list.push(r);
    reviewsBySlug.set(r.productSlug, list);
  }
  const reviewOps: any[] = [];
  catalog.products.forEach((p: any, productIndex: number) => {
    const product = prodBySlug.get(p.slug);
    if (!product) return;
    const list = reviewsBySlug.get(p.slug) ?? [];
    list.forEach((r, reviewIndex) => {
      const reviewer = customerDocs[(productIndex + reviewIndex) % customerDocs.length];
      const created = daysAgo(r.daysAgo ?? 10 + reviewIndex * 3);
      reviewOps.push({
        updateOne: {
          filter: { product: product._id, user: reviewer._id },
          update: {
            $set: { userName: r.reviewerName, rating: r.rating, title: r.title, body: r.body, verifiedPurchase: true, updatedAt: created },
            $setOnInsert: { product: product._id, user: reviewer._id, createdAt: created },
          },
          upsert: true,
        },
      });
    });
  });
  if (reviewOps.length) await Review.collection.bulkWrite(reviewOps, { ordered: false });

  // ---------- demo orders ----------
  const couponMap = new Map(COUPONS.map((c) => [c.code, c]));
  for (const spec of DEMO_ORDERS) {
    const orderNumber = `SZ-DEMO-${spec.n}`;
    if (await Order.exists({ orderNumber })) continue;

    const customer = custByEmail.get(spec.email);
    if (!customer) continue;
    const addr = customer.addresses[0] as any;
    const shippingAddress = {
      fullName: addr.fullName,
      line1: addr.line1,
      ...(addr.line2 ? { line2: addr.line2 } : {}),
      city: addr.city,
      state: addr.state,
      postalCode: addr.postalCode,
      country: 'IN',
      phone: addr.phone,
      ...(addr.label ? { label: addr.label } : {}),
    };

    const items: any[] = [];
    const priceLines: { lineTotal: number; gstRate: number }[] = [];
    for (const it of spec.items) {
      const p = prodBySlug.get(it.slug);
      if (!p) throw new Error(`Demo order ${orderNumber}: unknown product ${it.slug}`);
      const variant =
        p.variants.find((v) => (!it.size || v.size === it.size) && (!it.color || v.color === it.color)) ??
        p.variants.find((v) => v.stock > 0) ??
        p.variants[0];
      const lineTotal = p.price * it.qty;
      priceLines.push({ lineTotal, gstRate: p.gstRate });
      items.push({
        product: p._id,
        sku: variant.sku,
        title: p.title,
        brand: p.brand,
        image: p.images[0],
        variantLabel: [variant.size, variant.color].filter(Boolean).join(' / '),
        unitPrice: p.price,
        qty: it.qty,
        gstRate: p.gstRate,
      });
    }
    const subtotal = priceLines.reduce((n, l) => n + l.lineTotal, 0);
    let discount = 0;
    let couponCode: string | undefined;
    if (spec.couponCode) {
      const coupon = couponMap.get(spec.couponCode);
      const r = evaluateCoupon(coupon ? { ...coupon, usedCount: 0, isActive: true } : null, subtotal);
      if (!r.error && coupon) {
        discount = r.discount;
        couponCode = coupon.code;
      }
    }
    const totals = computeTotals({ lines: priceLines, subtotal, discount, shippingMethod: 'standard' });

    const placedAt = daysAgo(spec.daysAgo);
    const now = new Date();
    const isCancelled = spec.status === 'cancelled';
    const isDelivered = spec.status === 'delivered';
    const isCod = spec.method === 'cod';
    const wasPaid = isCod ? isDelivered : true;
    const deliveredAt = isDelivered ? new Date(Math.min(now.getTime(), placedAt.getTime() + Math.max(2, Math.min(4, spec.daysAgo * 0.6)) * 24 * 3600 * 1000)) : undefined;
    const cancelledAt = isCancelled ? new Date(Math.min(now.getTime(), placedAt.getTime() + 12 * 3600 * 1000)) : undefined;
    const trackingNumber = ['shipped', 'out_for_delivery', 'delivered'].includes(spec.status) ? `SZDEMO${crypto.createHash('md5').update(orderNumber).digest('hex').slice(0, 6).toUpperCase()}` : undefined;

    let paymentStatus: string;
    let refundedCents = 0;
    if (isCancelled) paymentStatus = isCod ? 'pending' : 'refunded';
    else paymentStatus = wasPaid ? 'paid' : 'pending';
    if (isCancelled && !isCod) refundedCents = totals.total;

    const progress: Record<string, string[]> = {
      confirmed: [],
      processing: ['processing'],
      shipped: ['processing', 'shipped'],
      out_for_delivery: ['processing', 'shipped', 'out_for_delivery'],
      delivered: ['processing', 'shipped', 'out_for_delivery', 'delivered'],
      cancelled: [],
    };
    const seq: string[] = ['placed'];
    if (!isCod) seq.push('paid');
    if (isCod && !isCancelled) seq.push('confirmed');
    if (isCancelled) seq.push('cancelled');
    else seq.push(...progress[spec.status]);
    if (isCancelled && !isCod) seq.push('refunded');

    const endAt = deliveredAt ?? cancelledAt ?? now;
    const notes: Record<string, string> = {
      placed: isCod ? 'Order placed — Cash on Delivery' : 'Order placed',
      paid: 'Payment received (demo)',
      confirmed: 'Order confirmed',
      processing: 'Packing your order',
      shipped: `Shipped (simulated tracking ${trackingNumber ?? ''})`.trim(),
      out_for_delivery: 'Out for delivery',
      delivered: 'Delivered',
      cancelled: spec.cancelReason ?? 'Order cancelled',
      refunded: 'Demo refund processed',
    };
    const timeline = seq.map((status, k) => ({
      status,
      note: status === 'paid' && isCod && isDelivered ? 'Cash collected on delivery' : notes[status],
      at: new Date(placedAt.getTime() + ((endAt.getTime() - placedAt.getTime()) * k) / Math.max(1, seq.length - 1)),
    }));
    if (isCod && isDelivered) {
      timeline.push({ status: 'paid', note: 'Cash collected on delivery', at: deliveredAt! });
    }

    const doc = stripUndefined({
      orderNumber,
      user: customer._id,
      email: spec.email,
      items,
      shippingAddress,
      shippingMethod: 'standard',
      subtotal: totals.subtotal,
      discount: totals.discount,
      shipping: totals.shipping,
      tax: totals.tax,
      taxableValue: totals.taxableValue,
      gstBreakdown: totals.gstBreakdown,
      total: totals.total,
      couponCode,
      paymentMethod: spec.method,
      paymentGateway: isCod ? 'cod' : 'demo',
      paymentStatus,
      paymentReference: isCod ? undefined : spec.method === 'upi' ? `DEMO-UPI-${spec.email.split('@')[0]}@okbank` : `DEMO-CARD-****${String(4000 + (spec.n % 900)).slice(-4)}`,
      fulfillmentStatus: spec.status,
      stockReserved: false,
      refundedCents,
      paidAt: wasPaid ? (isCod ? deliveredAt : new Date(placedAt.getTime() + 5 * 60 * 1000)) : undefined,
      codCollectedAt: isCod && isDelivered ? deliveredAt : undefined,
      deliveredAt,
      cancelledAt,
      cancelReason: spec.cancelReason,
      expectedDeliveryDate: addBusinessDays(placedAt, 4),
      trackingNumber,
      trackingCarrier: undefined,
      simulatedTracking: Boolean(trackingNumber),
      timeline,
      createdAt: placedAt,
      updatedAt: timeline[timeline.length - 1]?.at ?? placedAt,
    });
    await Order.collection.updateOne({ orderNumber }, { $setOnInsert: doc as any }, { upsert: true });
  }

  // Coupon usage reflects orders that actually used each code.
  for (const c of COUPONS) {
    const used = await Order.countDocuments({ couponCode: c.code, paymentStatus: { $in: ['paid', 'partially_refunded', 'refunded'] } });
    await Coupon.updateOne({ code: c.code }, { $set: { usedCount: used } });
  }

  const [nCats, nProducts, nReviews, nOrders, nUsers] = await Promise.all([
    Category.countDocuments(),
    Product.countDocuments({ isDemoData: true }),
    Review.countDocuments(),
    Order.countDocuments(),
    User.countDocuments(),
  ]);
  console.log(`\nSeeded ShopZone (idempotent):`);
  console.log(`  ${nCats} categories, ${nProducts} catalogue products, ${nReviews} reviews, ${nOrders} orders, ${nUsers} users`);
  console.log(`  Coupons: ${COUPONS.map((c) => c.code).join(', ')}`);
  console.log(`  Demo customer: customer@shopzone.in / ${CUSTOMER_PASSWORD}`);
  console.log(`  Admin: ${env.ADMIN_EMAIL} / ${env.ADMIN_PASSWORD ? '(ADMIN_PASSWORD from backend/.env)' : FALLBACK_ADMIN_PASSWORD}\n`);
  await mongoose.disconnect();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
