import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { fetchProductDetail } from '../lib/catalog';
import { formatINR } from '../lib/format';
import { useCart } from '../store/cart';
import { toast } from '../store/ui';
import type { Product } from '../types';
import { CloseIcon, EyeIcon } from './Icons';
import { ProductImage } from './ProductImage';
import { QtyStepper } from './QtyStepper';
import { Skeleton } from './Skeleton';
import { Stars } from './Stars';
import { VariantPicker } from './VariantPicker';

/** Quick view modal: fetches full product detail (variants, stock, specs) on open. */
export function QuickView({ product, open, onClose }: { product: Product; open: boolean; onClose: () => void }) {
  const [sku, setSku] = useState('');
  const [qty, setQty] = useState(1);
  const closeRef = useRef<HTMLButtonElement>(null);
  const q = useQuery({
    queryKey: ['product', product.slug],
    queryFn: () => fetchProductDetail(product.slug),
    enabled: open,
    staleTime: 60_000,
  });
  const detail = q.data?.product;
  const category = typeof product.category === 'object' ? product.category : null;

  useEffect(() => {
    if (!open) return;
    setQty(1);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = setTimeout(() => closeRef.current?.focus(), 30);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      clearTimeout(focusTimer);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!detail) return;
    const variants = detail.variants ?? [];
    setSku((cur) => (variants.some((v) => v.sku === cur && v.stock > 0) ? cur : (variants.find((v) => v.stock > 0) ?? variants[0])?.sku ?? ''));
  }, [detail]);

  if (!open) return null;

  const variants = detail?.variants ?? [];
  const variant = variants.find((v) => v.sku === sku);
  const selected = detail ?? product;
  const price = selected.price;
  const compare = selected.compareAtPrice;
  const discount = selected.discountPercent ?? 0;

  const add = () => {
    if (!detail || !variant || variant.stock <= 0) return;
    useCart.getState().add({ productId: detail._id, sku: variant.sku, qty: Math.min(qty, variant.stock) });
    toast.success(`${detail.title} added to cart`);
    onClose();
  };

  const modal = (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/55 p-3 backdrop-blur-sm animate-fade-in sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`qv-title-${product._id}`}
        className="relative grid max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-surface shadow-lift animate-fade-up md:grid-cols-[1.02fr_1fr] md:overflow-hidden"
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close quick view"
          className="absolute right-3.5 top-3.5 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-surface/95 text-ink shadow-card transition-colors hover:bg-raised"
        >
          <CloseIcon className="h-[18px] w-[18px]" />
        </button>

        <div className="relative bg-raised md:min-h-[520px]">
          <ProductImage
            src={product.images?.[0]}
            alt={product.title}
            className="aspect-[4/5] h-full w-full object-cover md:absolute md:inset-0 md:aspect-auto"
          />
          {discount > 0 && (
            <span className="badge absolute left-4 top-4 bg-maroon text-white">{discount}% off</span>
          )}
        </div>

        <div className="p-6 sm:p-8 md:max-h-[92vh] md:overflow-y-auto">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            {product.brand}
            {category?.name ? ` · ${category.name}` : ''}
          </p>
          <h2 id={`qv-title-${product._id}`} className="mt-1.5 font-display text-2xl font-bold leading-snug text-ink">
            <Link to={`/product/${product.slug}`} onClick={onClose} className="hover:text-maroon">
              {product.title}
            </Link>
          </h2>
          <div className="mt-2">
            <Stars value={selected.ratingAverage ?? 0} count={selected.ratingCount ?? 0} size="md" />
          </div>

          <div className="mt-4 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <span className="font-display text-2xl font-bold text-ink">{formatINR(price)}</span>
            {compare && compare > price && (
              <>
                <span className="text-sm text-muted line-through">{formatINR(compare)}</span>
                <span className="text-sm font-semibold text-ok">
                  Save {formatINR(compare - price)}
                </span>
              </>
            )}
          </div>
          <p className="mt-1 text-xs text-muted">
            Inclusive of all taxes{selected.gstRate !== undefined ? ` · ${selected.gstRate}% GST` : ''}
          </p>

          <div className="mt-5">
            {q.isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-4 w-28" />
                <div className="flex gap-2">
                  <Skeleton className="h-9 w-16 rounded-full" />
                  <Skeleton className="h-9 w-16 rounded-full" />
                  <Skeleton className="h-9 w-16 rounded-full" />
                </div>
              </div>
            ) : q.isError ? (
              <p className="rounded-xl bg-danger/[0.06] px-4 py-3 text-sm text-danger">
                Could not load options right now. Please open the product page.
              </p>
            ) : (
              <VariantPicker
                product={detail!}
                value={sku}
                label={variants.some((v) => v.size) && !variants.some((v) => v.color) ? 'Select size' : 'Choose an option'}
                onChange={(next) => {
                  setSku(next);
                  const v = variants.find((x) => x.sku === next);
                  if (v) setQty((cur) => Math.min(Math.max(1, cur), Math.max(1, v.stock)));
                }}
              />
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <QtyStepper value={qty} onChange={setQty} max={Math.max(1, variant?.stock ?? 1)} label="Quantity" />
            {variant && variant.stock > 0 && variant.stock <= 5 && (
              <span className="text-xs font-medium text-saffron">Only {variant.stock} left</span>
            )}
            {variant && variant.stock <= 0 && <span className="text-xs font-medium text-danger">Out of stock</span>}
          </div>

          <div className="mt-5 flex flex-col gap-2.5">
            <button type="button" className="btn-primary btn-lg w-full" disabled={!detail || !variant || variant.stock <= 0} onClick={add}>
              {variant && variant.stock <= 0 ? 'Out of stock' : 'Add to Cart'}
            </button>
            <Link to={`/product/${product.slug}`} onClick={onClose} className="btn-outline w-full">
              <EyeIcon className="h-4 w-4" /> View full details
            </Link>
          </div>

          {selected.description && <p className="mt-5 text-sm leading-relaxed text-muted line-clamp-3">{selected.description}</p>}
          <p className="mt-4 text-xs text-muted">Free standard delivery on orders of ₹999+ · Easy returns</p>
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
