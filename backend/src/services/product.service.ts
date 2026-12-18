import { FilterQuery, Types } from 'mongoose';
import { Category } from '../models/Category';
import { Order } from '../models/Order';
import { IProduct, Product } from '../models/Product';
import { Review } from '../models/Review';
import { ApiError } from '../utils/ApiError';
import { paginate } from '../utils/http';
import { escapeRegex, slugify } from '../utils/slug';

/** Fields needed to render a product card. Keeps list payloads small. */
export const CARD_FIELDS =
  'title slug brand price compareAtPrice discountPercent gstRate ratingAverage ratingCount images totalStock returnDays category subcategory isFeatured isTrending isBestseller isNewArrival createdAt';

export interface ListParams {
  q?: string;
  category?: string;
  subcategory?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  rating?: number;
  discount?: number;
  inStock?: 'true' | 'false';
  sort: 'relevance' | 'newest' | 'price_asc' | 'price_desc' | 'rating' | 'popular' | 'discount';
  page: number;
  limit: number;
}

const titleCase = (slug: string) =>
  slug
    .split(/[-_]/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');

function searchFilter(q: string): FilterQuery<IProduct> {
  const tokens = q
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6)
    .map(escapeRegex);
  if (!tokens.length) return {};
  return {
    $and: tokens.map((tok) => ({
      $or: [{ title: { $regex: tok, $options: 'i' } }, { brand: { $regex: tok, $options: 'i' } }, { tags: { $regex: tok, $options: 'i' } }],
    })),
  };
}

export async function listProducts(p: ListParams) {
  const filter: FilterQuery<IProduct> = { isActive: true, ...(p.q ? searchFilter(p.q) : {}) };
  if (p.category) {
    const cat = await Category.findOne({ slug: p.category, isActive: true }).select('_id').lean();
    if (!cat) return { items: [], meta: paginate(p.page, p.limit, 0) };
    filter.category = cat._id;
  }
  if (p.subcategory) filter.subcategory = p.subcategory.toLowerCase();
  if (p.brand) filter.brand = { $in: p.brand.split(',').map((b) => b.trim()).filter(Boolean) };
  if (p.minPrice !== undefined || p.maxPrice !== undefined) {
    filter.price = {
      ...(p.minPrice !== undefined ? { $gte: p.minPrice } : {}),
      ...(p.maxPrice !== undefined ? { $lte: p.maxPrice } : {}),
    };
  }
  if (p.rating) filter.ratingAverage = { $gte: p.rating };
  if (p.discount) filter.discountPercent = { $gte: p.discount };
  if (p.inStock === 'true') filter.totalStock = { $gt: 0 };
  if (p.inStock === 'false') filter.totalStock = { $lte: 0 };

  const sortMap: Record<string, any> = {
    relevance: p.q ? { soldCount: -1, ratingAverage: -1 } : { createdAt: -1 },
    newest: { createdAt: -1 },
    price_asc: { price: 1 },
    price_desc: { price: -1 },
    rating: { ratingAverage: -1, ratingCount: -1 },
    popular: { soldCount: -1, ratingCount: -1 },
    discount: { discountPercent: -1, soldCount: -1 },
  };
  const sort = sortMap[p.sort] ?? sortMap.newest;

  const [items, total] = await Promise.all([
    Product.find(filter)
      .select(CARD_FIELDS)
      .populate('category', 'name slug')
      .sort({ ...sort, _id: 1 })
      .skip((p.page - 1) * p.limit)
      .limit(p.limit)
      .lean(),
    Product.countDocuments(filter),
  ]);
  return { items, meta: paginate(p.page, p.limit, total) };
}

export async function facets(p: { category?: string; subcategory?: string } = {}) {
  const base: FilterQuery<IProduct> = { isActive: true };
  let categoryDoc: { subcategories?: { slug: string; name: string }[] } | null = null;
  if (p.category) {
    const cat = await Category.findOne({ slug: p.category, isActive: true }).lean();
    if (!cat) return { brands: [], price: { min: 0, max: 0 }, subcategories: [], total: 0 };
    categoryDoc = cat as any;
    base.category = cat._id;
  }
  const scope: FilterQuery<IProduct> = { ...base, ...(p.subcategory ? { subcategory: p.subcategory.toLowerCase() } : {}) };

  const [brands, price, subcats, total] = await Promise.all([
    Product.aggregate([{ $match: scope }, { $group: { _id: '$brand', count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }]),
    Product.aggregate([{ $match: scope }, { $group: { _id: null, min: { $min: '$price' }, max: { $max: '$price' } } }]),
    Product.aggregate([{ $match: base }, { $group: { _id: '$subcategory', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    Product.countDocuments(scope),
  ]);
  const names = new Map((categoryDoc?.subcategories ?? []).map((s) => [s.slug, s.name]));
  return {
    brands: brands.map((b) => ({ name: b._id as string, count: b.count as number })),
    price: { min: price[0]?.min ?? 0, max: price[0]?.max ?? 0 },
    subcategories: subcats
      .filter((s) => typeof s._id === 'string' && s._id.length > 0)
      .map((s) => ({ slug: s._id as string, name: names.get(s._id as string) ?? titleCase(s._id as string), count: s.count as number })),
    total,
  };
}

export async function suggest(q: string, limit: number) {
  const filter: FilterQuery<IProduct> = { isActive: true, ...searchFilter(q) };
  return Product.find(filter)
    .select('title slug brand price compareAtPrice discountPercent images ratingAverage totalStock category')
    .populate('category', 'name slug')
    .sort({ soldCount: -1, ratingAverage: -1 })
    .limit(limit)
    .lean();
}

export async function getBySlug(slug: string) {
  const product = await Product.findOne({ slug, isActive: true }).populate('category', 'name slug subcategories').lean();
  if (!product) throw new ApiError(404, 'Product not found.', 'NOT_FOUND');
  const categoryId = (product.category as any)?._id ?? product.category;
  const related = await Product.find({ category: categoryId, _id: { $ne: product._id }, isActive: true })
    .select(CARD_FIELDS)
    .populate('category', 'name slug')
    .sort({ soldCount: -1 })
    .limit(4)
    .lean();
  return { product, related };
}

export async function getByIds(ids: string[]) {
  const valid = ids.filter((i) => Types.ObjectId.isValid(i)).slice(0, 100);
  return Product.find({ _id: { $in: valid }, isActive: true }).select(CARD_FIELDS).populate('category', 'name slug').lean();
}

export async function home() {
  const card = (filter: FilterQuery<IProduct>, sort: any, limit = 8) =>
    Product.find({ isActive: true, ...filter })
      .select(CARD_FIELDS)
      .populate('category', 'name slug')
      .sort(sort)
      .limit(limit)
      .lean();

  const [categoryDocs, categoryCounts, featured, trending, bestsellers, deals, newArrivals, under999, brandAgg] = await Promise.all([
    Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
    Product.aggregate([{ $match: { isActive: true } }, { $group: { _id: '$category', count: { $sum: 1 } } }]),
    card({ isFeatured: true }, { soldCount: -1, ratingAverage: -1 }),
    card({ isTrending: true }, { soldCount: -1, ratingAverage: -1 }),
    card({ isBestseller: true }, { soldCount: -1 }),
    card({ discountPercent: { $gte: 10 } }, { discountPercent: -1, soldCount: -1 }),
    card({ isNewArrival: true }, { createdAt: -1 }),
    card({ price: { $lte: 99900 } }, { soldCount: -1 }),
    Product.aggregate([
      { $match: { isActive: true } },
      {
        $group: {
          _id: '$brand',
          count: { $sum: 1 },
          image: { $first: { $arrayElemAt: ['$images', 0] } },
          minPrice: { $min: '$price' },
        },
      },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 12 },
    ]),
  ]);
  const countByCat = new Map(categoryCounts.map((c) => [String(c._id), c.count as number]));
  const categories = categoryDocs.map((c) => ({ ...c, productCount: countByCat.get(String(c._id)) ?? 0 }));
  return {
    categories,
    featured,
    trending,
    bestsellers,
    deals,
    newArrivals,
    under999,
    brands: brandAgg.map((b) => ({ name: b._id as string, count: b.count as number, image: b.image as string | undefined, minPrice: b.minPrice as number })),
  };
}

export async function listReviews(productId: string, page: number, limit: number) {
  const [items, total] = await Promise.all([
    Review.find({ product: productId }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Review.countDocuments({ product: productId }),
  ]);
  return { items, meta: paginate(page, limit, total) };
}

export async function addReview(userId: string, userName: string, slug: string, input: { rating: number; title?: string; body: string }) {
  const product = await Product.findOne({ slug, isActive: true }).select('_id').lean();
  if (!product) throw new ApiError(404, 'Product not found.', 'NOT_FOUND');
  if (await Review.exists({ product: product._id, user: userId })) {
    throw new ApiError(409, 'You have already reviewed this product.', 'ALREADY_REVIEWED');
  }
  const verified = Boolean(
    await Order.exists({
      user: userId,
      'items.product': product._id,
      fulfillmentStatus: { $ne: 'cancelled' },
      $or: [{ paymentStatus: { $in: ['paid', 'partially_refunded'] } }, { paymentMethod: 'cod', fulfillmentStatus: 'delivered' }],
    }),
  );
  const review = await Review.create({ ...input, product: product._id, user: userId, userName, verifiedPurchase: verified });
  const [agg] = await Review.aggregate([
    { $match: { product: product._id } },
    { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } },
  ]);
  await Product.updateOne({ _id: product._id }, { $set: { ratingAverage: Math.round(agg.avg * 10) / 10, ratingCount: agg.n } });
  return review;
}

// ---------- admin ----------
async function uniqueSlug(title: string, ignoreId?: string) {
  const base = slugify(title);
  let slug = base;
  for (let n = 2; await Product.exists({ slug, ...(ignoreId ? { _id: { $ne: ignoreId } } : {}) }); n++) slug = `${base}-${n}`;
  return slug;
}
function cleanInput(input: any) {
  return {
    ...input,
    subcategory: input.subcategory ? String(input.subcategory).toLowerCase() : '',
    compareAtPrice: input.compareAtPrice || undefined,
    hsnCode: input.hsnCode || undefined,
  };
}
export async function createProduct(input: any) {
  if (!(await Category.exists({ _id: input.category }))) throw new ApiError(400, 'Choose a valid category.', 'BAD_CATEGORY');
  const p = new Product({ ...cleanInput(input), slug: await uniqueSlug(input.title) });
  await p.save();
  return p;
}
export async function updateProduct(id: string, input: any) {
  const p = await Product.findById(id);
  if (!p) throw new ApiError(404, 'Product not found.', 'NOT_FOUND');
  if (!(await Category.exists({ _id: input.category }))) throw new ApiError(400, 'Choose a valid category.', 'BAD_CATEGORY');
  if (input.title !== p.title) p.slug = await uniqueSlug(input.title, id);
  p.set(cleanInput(input));
  await p.save(); // pre-save recalculates totalStock and discountPercent
  return p;
}
export async function deleteProduct(id: string) {
  const p = await Product.findByIdAndDelete(id);
  if (!p) throw new ApiError(404, 'Product not found.', 'NOT_FOUND');
  await Review.deleteMany({ product: id });
}
export async function adminList(q: string | undefined, page: number, limit: number) {
  const filter: FilterQuery<IProduct> = q
    ? { $or: [{ title: { $regex: escapeRegex(q), $options: 'i' } }, { brand: { $regex: escapeRegex(q), $options: 'i' } }] }
    : {};
  const [items, total] = await Promise.all([
    Product.find(filter).populate('category', 'name slug').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Product.countDocuments(filter),
  ]);
  return { items, meta: paginate(page, limit, total) };
}
