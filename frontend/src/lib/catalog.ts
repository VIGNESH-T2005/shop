import { api } from './api';
import type { Product } from '../types';

/** Fallback category navigation (matches the seeded catalogue) so the footer works even if the API is briefly unreachable. */
export const FALLBACK_CATEGORIES = [
  { slug: 'fashion', name: 'Fashion' },
  { slug: 'electronics', name: 'Electronics' },
  { slug: 'beauty', name: 'Beauty' },
  { slug: 'home-living', name: 'Home & Living' },
  { slug: 'footwear', name: 'Footwear' },
  { slug: 'accessories', name: 'Accessories' },
  { slug: 'sports', name: 'Sports' },
  { slug: 'lifestyle', name: 'Lifestyle' },
];

export interface ProductDetailResponse {
  product: Product;
  related: Product[];
}

export const fetchProductDetail = (slug: string) => api<ProductDetailResponse>(`/products/${slug}`);
export const fetchProductsByIds = (ids: string[]) =>
  ids.length ? api<Product[]>(`/products/by-ids?ids=${encodeURIComponent(ids.join(','))}`) : Promise.resolve([]);
