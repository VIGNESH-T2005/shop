import { useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchProductDetail } from '../lib/catalog';
import { discountPct, formatINR, variantLabel } from '../lib/format';
import { useCart } from '../store/cart';
import { toast } from '../store/ui';
import { useWishlist } from '../store/wishlist';
import type { Product } from '../types';
import { BagIcon, EyeIcon, HeartIcon } from './Icons';
import { ProductImage } from './ProductImage';
import { QuickView } from './QuickView';
import { Spinner } from './StateViews';
import { Stars } from './Stars';

export function ProductCard({ product: p, className }: { product: Product; className?: string }) {
  const qc = useQueryClient();
  const wished = useWishlist((s) => s.ids.includes(p._id));
  const toggleWishlist = useWishlist((s) => s.toggle);
  const [quickOpen, setQuickOpen] = useState(false);
  const [adding, setAdding] = useState(false);

  const pct = p.discountPercent || discountPct(p.price, p.compareAtPrice);
  const outOfStock = p.totalStock <= 0;

  const addToCart = async () => {
    if (outOfStock) {
      toast.info('This product is currently out of stock.');
      return;
    }
    setAdding(true);
    try {
      const detail = await qc.fetchQuery({
        queryKey: ['product', p.slug],
        queryFn: () => fetchProductDetail(p.slug),
        staleTime: 60_000,
      });
      const inStock = (detail.product.variants ?? []).filter((v) => v.stock > 0);
      if (!inStock.length) {
        toast.info('This product is currently out of stock.');
        return;
      }
      const distinct = new Set(inStock.map((v) => variantLabel(v) || 'Standard'));
      if (inStock.length === 1 || distinct.size === 1) {
        useCart.getState().add({ productId: detail.product._id, sku: inStock[0].sku, qty: 1 });
        toast.success(`${p.title} added to cart`);
      } else {
        setQuickOpen(true);
      }
    } catch (e) {
      toast.error((e as Error).message || 'Could not add this product. Please try again.');
    } finally {
      setAdding(false);
    }
  };

  return (
    <>
      <article
        className={clsx(
          'group relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-all duration-300 hover:-translate-y-0.5 hover:border-maroon/20 hover:shadow-card',
          className,
        )}
      >
        <div className="relative aspect-[4/5] overflow-hidden bg-raised">
          <Link to={`/product/${p.slug}`} className="block h-full w-full" tabIndex={-1} aria-hidden="true">
            <ProductImage
              src={p.images?.[0]}
              alt={p.title}
              className={clsx(
                'h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]',
                outOfStock && 'opacity-60',
              )}
            />
          </Link>

          <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-1.5">
            {pct >= 5 && <span className="badge bg-maroon text-white shadow-sm">{pct}% off</span>}
            {p.isNewArrival && pct < 5 && <span className="badge bg-forest text-white shadow-sm">New</span>}
            {p.isBestseller && !outOfStock && pct < 5 && !p.isNewArrival && (
              <span className="badge bg-surface/95 text-maroon shadow-sm">Bestseller</span>
            )}
          </div>

          <button
            type="button"
            aria-label={wished ? `Remove ${p.title} from wishlist` : `Add ${p.title} to wishlist`}
            aria-pressed={wished}
            onClick={() => void toggleWishlist(p._id)}
            className={clsx(
              'absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-surface/95 shadow-card backdrop-blur transition-all hover:scale-105',
              wished ? 'text-maroon' : 'text-ink/60 hover:text-maroon',
            )}
          >
            <HeartIcon className="h-[18px] w-[18px]" fill={wished ? 'currentColor' : 'none'} />
          </button>

          {outOfStock && (
            <div className="absolute inset-x-0 bottom-0 bg-ink/75 py-2 text-center text-xs font-semibold uppercase tracking-wider text-white">
              Out of stock
            </div>
          )}

          {!outOfStock && (
            <button
              type="button"
              onClick={() => setQuickOpen(true)}
              className="absolute inset-x-3 bottom-3 hidden items-center justify-center gap-1.5 rounded-full bg-surface/95 py-2 text-xs font-semibold text-ink shadow-card backdrop-blur transition-all hover:bg-surface hover:text-maroon sm:flex sm:translate-y-2 sm:opacity-0 sm:group-hover:translate-y-0 sm:group-hover:opacity-100 sm:focus-visible:translate-y-0 sm:focus-visible:opacity-100"
            >
              <EyeIcon className="h-4 w-4" /> Quick view
            </button>
          )}
        </div>

        <div className="flex flex-1 flex-col p-3.5 sm:p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">{p.brand}</p>
          <h3 className="mt-1 font-sans text-[13.5px] font-medium leading-snug text-ink">
            <Link to={`/product/${p.slug}`} className="line-clamp-2 transition-colors hover:text-maroon">
              {p.title}
            </Link>
          </h3>

          <div className="mt-1.5 min-h-[18px]">
            {p.ratingCount > 0 ? (
              <Stars value={p.ratingAverage ?? 0} count={p.ratingCount} />
            ) : (
              <span className="text-xs text-muted">No reviews yet</span>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-display text-[17px] font-bold text-ink">{formatINR(p.price)}</span>
            {p.compareAtPrice && p.compareAtPrice > p.price && (
              <span className="text-xs text-muted line-through">{formatINR(p.compareAtPrice)}</span>
            )}
          </div>

          <div className="mt-auto pt-3">
            {outOfStock ? (
              <button type="button" disabled className="btn-outline btn-sm w-full">
                Out of stock
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => void addToCart()} disabled={adding} className="btn-primary btn-sm min-w-0 flex-1">
                  {adding ? <Spinner className="h-3.5 w-3.5" /> : <BagIcon className="h-3.5 w-3.5" />}
                  <span className="truncate">Add to Cart</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQuickOpen(true)}
                  aria-label={`Quick view ${p.title}`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line text-ink/70 transition-colors hover:border-maroon/40 hover:text-maroon sm:hidden"
                >
                  <EyeIcon className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </article>
      <QuickView product={p} open={quickOpen} onClose={() => setQuickOpen(false)} />
    </>
  );
}
