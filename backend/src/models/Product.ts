import { Schema, model, Types } from 'mongoose';

export const GST_RATES = [0, 5, 12, 18, 28] as const;

export interface IVariant {
  sku: string;
  /** Size, storage or pack label — whatever distinguishes the variant. */
  size?: string;
  color?: string;
  stock: number;
}
export interface ISpec {
  label: string;
  value: string;
}
export interface IProduct {
  _id: Types.ObjectId;
  title: string;
  slug: string;
  description: string;
  /** All money values are integer paise (INR). Prices are inclusive of GST. */
  price: number;
  compareAtPrice?: number;
  discountPercent: number;
  images: string[];
  category: Types.ObjectId | any;
  subcategory?: string;
  brand: string;
  variants: IVariant[];
  specs: ISpec[];
  gstRate: number;
  hsnCode?: string;
  returnDays: number;
  ratingAverage: number;
  ratingCount: number;
  tags: string[];
  isActive: boolean;
  isFeatured: boolean;
  isTrending: boolean;
  isBestseller: boolean;
  isNewArrival: boolean;
  isDemoData: boolean;
  totalStock: number;
  soldCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const variantSchema = new Schema<IVariant>(
  {
    sku: { type: String, required: true, trim: true, maxlength: 64 },
    size: { type: String, trim: true, maxlength: 40 },
    color: { type: String, trim: true, maxlength: 40 },
    stock: { type: Number, required: true, min: 0, default: 0 },
  },
  { _id: false },
);
const specSchema = new Schema<ISpec>(
  {
    label: { type: String, required: true, trim: true, maxlength: 60 },
    value: { type: String, required: true, trim: true, maxlength: 240 },
  },
  { _id: false },
);

const schema = new Schema<IProduct>(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    slug: { type: String, required: true, unique: true, lowercase: true },
    description: { type: String, required: true, maxlength: 5000 },
    price: { type: Number, required: true, min: 0, validate: Number.isInteger },
    compareAtPrice: { type: Number, min: 0, validate: Number.isInteger },
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    images: { type: [String], default: [] },
    category: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    subcategory: { type: String, trim: true, lowercase: true, maxlength: 60, default: '' },
    brand: { type: String, required: true, trim: true, maxlength: 80 },
    variants: {
      type: [variantSchema],
      validate: [(v: IVariant[]) => v.length > 0, 'At least one variant is required'],
    },
    specs: { type: [specSchema], default: [] },
    gstRate: { type: Number, enum: GST_RATES, default: 18 },
    hsnCode: { type: String, trim: true, maxlength: 12 },
    returnDays: { type: Number, default: 7, min: 0, max: 30 },
    ratingAverage: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
    tags: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
    isFeatured: { type: Boolean, default: false },
    isTrending: { type: Boolean, default: false },
    isBestseller: { type: Boolean, default: false },
    isNewArrival: { type: Boolean, default: false },
    isDemoData: { type: Boolean, default: false },
    totalStock: { type: Number, default: 0, min: 0 },
    soldCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

schema.pre('save', function (next) {
  this.totalStock = this.variants.reduce((n, v) => n + v.stock, 0);
  this.discountPercent =
    this.compareAtPrice && this.compareAtPrice > this.price
      ? Math.round(((this.compareAtPrice - this.price) / this.compareAtPrice) * 100)
      : 0;
  next();
});

schema.index({ category: 1, subcategory: 1, isActive: 1 });
schema.index({ isActive: 1, price: 1 });
schema.index({ isActive: 1, discountPercent: -1 });
schema.index({ brand: 1, isActive: 1 });
schema.index({ isActive: 1, isTrending: 1, soldCount: -1 });
schema.index({ isActive: 1, isBestseller: 1, soldCount: -1 });
schema.index({ isActive: 1, isNewArrival: 1, createdAt: -1 });
schema.index({ isActive: 1, isFeatured: 1 });
schema.index({ isActive: 1, createdAt: -1 });
schema.index({ isActive: 1, soldCount: -1 });
schema.index(
  { title: 'text', brand: 'text', tags: 'text', description: 'text' },
  { weights: { title: 10, brand: 5, tags: 4, description: 1 }, name: 'product_text' },
);

export const Product = model<IProduct>('Product', schema);
