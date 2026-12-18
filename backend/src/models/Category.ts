import { Schema, model } from 'mongoose';

export interface ISubcategory {
  slug: string;
  name: string;
}
export interface ICategory {
  _id: any;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  subcategories: ISubcategory[];
  sortOrder: number;
  isActive: boolean;
}
const subcategorySchema = new Schema<ISubcategory>(
  {
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 60 },
    name: { type: String, required: true, trim: true, maxlength: 80 },
  },
  { _id: false },
);

const schema = new Schema<ICategory>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, unique: true, lowercase: true },
    description: { type: String, maxlength: 500 },
    image: String,
    subcategories: { type: [subcategorySchema], default: [] },
    sortOrder: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
schema.index({ isActive: 1, sortOrder: 1 });
export const Category = model<ICategory>('Category', schema);
