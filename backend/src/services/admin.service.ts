import { FilterQuery } from 'mongoose';
import { cloudinary, cloudinaryConfigured } from '../config/cloudinary';
import { Category } from '../models/Category';
import { Coupon } from '../models/Coupon';
import { Order } from '../models/Order';
import { Product } from '../models/Product';
import { IUser, User } from '../models/User';
import { ApiError } from '../utils/ApiError';
import { paginate } from '../utils/http';
import { escapeRegex, slugify } from '../utils/slug';

export async function stats() {
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const collected = { paymentStatus: { $in: ['paid', 'partially_refunded'] } };
  const [revenueByDay, totals, topProducts, lowStock, customers, productCount, toFulfil, recentOrders, statusBreakdown, totalOrders, pendingOrders] = await Promise.all([
    Order.aggregate([
      { $match: { ...collected, createdAt: { $gte: since } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          revenue: { $sum: { $subtract: ['$total', '$refundedCents'] } },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Order.aggregate([
      { $match: collected },
      { $group: { _id: null, revenue: { $sum: { $subtract: ['$total', '$refundedCents'] } }, orders: { $sum: 1 } } },
    ]),
    Order.aggregate([
      { $match: { paymentStatus: { $in: ['paid', 'partially_refunded'] }, fulfillmentStatus: { $ne: 'cancelled' } } },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.product',
          title: { $first: '$items.title' },
          image: { $first: '$items.image' },
          units: { $sum: '$items.qty' },
          revenue: { $sum: { $multiply: ['$items.unitPrice', '$items.qty'] } },
        },
      },
      { $sort: { units: -1 } },
      { $limit: 8 },
    ]),
    Product.aggregate([
      { $match: { isActive: true } },
      { $unwind: '$variants' },
      { $match: { 'variants.stock': { $lte: 5 } } },
      { $project: { title: 1, slug: 1, image: { $arrayElemAt: ['$images', 0] }, sku: '$variants.sku', stock: '$variants.stock' } },
      { $sort: { stock: 1 } },
      { $limit: 20 },
    ]),
    User.countDocuments({ role: 'customer' }),
    Product.countDocuments({ isActive: true }),
    Order.countDocuments({ fulfillmentStatus: { $in: ['confirmed', 'processing'] } }),
    Order.find()
      .select('orderNumber email total paymentStatus fulfillmentStatus paymentMethod paymentGateway createdAt user items.title items.qty items.image')
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .limit(6)
      .lean(),
    Order.aggregate([{ $group: { _id: '$fulfillmentStatus', count: { $sum: 1 } } }]),
    Order.countDocuments(),
    Order.countDocuments({ paymentStatus: 'pending', fulfillmentStatus: { $in: ['confirmed', 'processing'] }, paymentMethod: 'cod' }),
  ]);
  return {
    revenueByDay: revenueByDay.map((d) => ({ date: d._id as string, revenue: d.revenue as number, orders: d.orders as number })),
    totalRevenue: (totals[0]?.revenue as number) ?? 0,
    paidOrders: (totals[0]?.orders as number) ?? 0,
    totalOrders,
    customers,
    products: productCount,
    toFulfil,
    codPending: pendingOrders,
    recentOrders: recentOrders.map((o: any) => ({
      _id: String(o._id),
      orderNumber: o.orderNumber,
      email: o.email,
      customerName: o.user?.name ?? null,
      total: o.total,
      paymentStatus: o.paymentStatus,
      paymentMethod: o.paymentMethod,
      fulfillmentStatus: o.fulfillmentStatus,
      items: o.items?.map((i: any) => ({ title: i.title, qty: i.qty, image: i.image })) ?? [],
      createdAt: o.createdAt,
    })),
    statusBreakdown: statusBreakdown.map((s) => ({ status: s._id as string, count: s.count as number })),
    topProducts: topProducts.map((t) => ({
      productId: String(t._id),
      title: t.title as string,
      image: t.image as string | undefined,
      units: t.units as number,
      revenue: t.revenue as number,
    })),
    lowStock,
  };
}

// ---------- categories ----------
export async function listCategories() {
  const [cats, counts] = await Promise.all([
    Category.find().sort({ sortOrder: 1, name: 1 }).lean(),
    Product.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]),
  ]);
  const byCat = new Map(counts.map((c) => [String(c._id), c.count as number]));
  return cats.map((c) => ({ ...c, productCount: byCat.get(String(c._id)) ?? 0 }));
}
export async function saveCategory(id: string | undefined, input: any) {
  const subcategories = (input.subcategories ?? []).map((s: any) => ({
    slug: s.slug || slugify(s.name),
    name: s.name,
  }));
  const data = { ...input, image: input.image || undefined, subcategories };
  if (!id) {
    const base = slugify(input.name);
    let slug = base;
    for (let n = 2; await Category.exists({ slug }); n++) slug = `${base}-${n}`;
    return Category.create({ ...data, slug });
  }
  const c = await Category.findByIdAndUpdate(id, data, { new: true, runValidators: true });
  if (!c) throw new ApiError(404, 'Category not found.', 'NOT_FOUND');
  return c;
}
export async function deleteCategory(id: string) {
  if (await Product.exists({ category: id })) throw new ApiError(409, 'Move or delete this category’s products first.', 'IN_USE');
  const c = await Category.findByIdAndDelete(id);
  if (!c) throw new ApiError(404, 'Category not found.', 'NOT_FOUND');
}

// ---------- coupons ----------
export async function saveCoupon(id: string | undefined, input: any) {
  if (input.type === 'percent' && input.value > 100) throw new ApiError(400, 'A percentage coupon cannot exceed 100.', 'BAD_VALUE');
  if (!id) return Coupon.create(input);
  const c = await Coupon.findByIdAndUpdate(id, input, { new: true, runValidators: true });
  if (!c) throw new ApiError(404, 'Coupon not found.', 'NOT_FOUND');
  return c;
}

// ---------- users ----------
export async function listUsers(q: string | undefined, page: number, limit: number) {
  const filter: FilterQuery<IUser> = q ? { $or: [{ email: { $regex: escapeRegex(q), $options: 'i' } }, { name: { $regex: escapeRegex(q), $options: 'i' } }] } : {};
  const [users, total] = await Promise.all([
    User.find(filter).select('name email role isActive emailVerified createdAt addresses').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  const agg = await Order.aggregate([
    { $match: { user: { $in: users.map((u) => u._id) } } },
    {
      $group: {
        _id: '$user',
        orders: { $sum: 1 },
        spent: {
          $sum: {
            $cond: [{ $in: ['$paymentStatus', ['paid', 'partially_refunded']] }, { $subtract: ['$total', '$refundedCents'] }, 0],
          },
        },
      },
    },
  ]);
  const byUser = new Map(agg.map((a) => [String(a._id), a]));
  const items = users.map((u) => ({
    ...u,
    addressCount: u.addresses?.length ?? 0,
    addresses: undefined,
    ordersCount: (byUser.get(String(u._id))?.orders as number) ?? 0,
    totalSpent: (byUser.get(String(u._id))?.spent as number) ?? 0,
  }));
  return { items, meta: paginate(page, limit, total) };
}
export async function getUserDetail(id: string) {
  const user = await User.findById(id).select('name email role isActive emailVerified createdAt addresses').lean();
  if (!user) throw new ApiError(404, 'Customer not found.', 'NOT_FOUND');
  const orders = await Order.find({ user: id }).sort({ createdAt: -1 }).limit(50).lean();
  const spent = orders
    .filter((o) => ['paid', 'partially_refunded'].includes(o.paymentStatus))
    .reduce((n, o) => n + (o.total - (o.refundedCents ?? 0)), 0);
  return { user, orders, stats: { orders: orders.length, spent } };
}
export async function updateUser(actorId: string, id: string, input: { role?: 'customer' | 'admin'; isActive?: boolean }) {
  if (actorId === id && (input.role === 'customer' || input.isActive === false)) {
    throw new ApiError(400, 'You cannot remove your own admin access.', 'SELF_DEMOTE');
  }
  const update: Record<string, unknown> = {};
  if (input.role !== undefined) update.role = input.role;
  if (input.isActive !== undefined) update.isActive = input.isActive;
  if (input.isActive === false) update.sessions = [];
  const u = await User.findByIdAndUpdate(id, { $set: update }, { new: true }).select('name email role isActive');
  if (!u) throw new ApiError(404, 'User not found.', 'NOT_FOUND');
  return u;
}

// ---------- uploads ----------
export async function uploadImages(files: Express.Multer.File[]) {
  if (!cloudinaryConfigured()) {
    throw new ApiError(503, 'Image uploads are not set up. Add the CLOUDINARY_* variables, or paste image URLs instead.', 'CLOUDINARY_NOT_CONFIGURED');
  }
  return Promise.all(
    files.map(
      (f) =>
        new Promise<string>((resolve, reject) => {
          cloudinary.uploader
            .upload_stream({ folder: 'shopzone/products', resource_type: 'image' }, (err, res) => (err || !res ? reject(err) : resolve(res.secure_url)))
            .end(f.buffer);
        }),
    ),
  );
}
