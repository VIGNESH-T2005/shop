import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AmountSummary } from '../components/AmountSummary';
import {
  AlertIcon,
  BagIcon,
  BanknoteIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  HeartIcon,
  MapPinIcon,
  PackageIcon,
  ReturnIcon,
  ShieldIcon,
  TruckIcon,
} from '../components/Icons';
import { ProductImage } from '../components/ProductImage';
import { ProductRail } from '../components/ProductRail';
import { QtyStepper } from '../components/QtyStepper';
import { Seo } from '../components/Seo';
import { Skeleton } from '../components/Skeleton';
import { StarInput, Stars } from '../components/Stars';
import { EmptyState, ErrorState, PageLoader, Spinner } from '../components/StateViews';
import { VariantPicker } from '../components/VariantPicker';
import { ApiError, api, apiList } from '../lib/api';
import { fetchProductDetail, fetchProductsByIds } from '../lib/catalog';
import { addBusinessDays, discountPct, formatDate, formatDeliveryDate, formatINR, variantLabel } from '../lib/format';
import { isValidPincode } from '../lib/india';
import { useAuth } from '../store/auth';
import { useCart } from '../store/cart';
import { useRecentlyViewed } from '../store/recentlyViewed';
import { toast } from '../store/ui';
import { useWishlist } from '../store/wishlist';
import type { Meta, Product, Review, Serviceability } from '../types';

const REVIEWS_PER_PAGE = 10;

export default function ProductPage() {
  const { slug = '' } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();

  const q = useQuery({
    queryKey: ['product', slug],
    queryFn: () => fetchProductDetail(slug),
    enabled: Boolean(slug),
  });
  const product = q.data?.product;
  const related = q.data?.related ?? [];

  const [sku, setSku] = useState('');
  const [qty, setQty] = useState(1);
  const [imgIndex, setImgIndex] = useState(0);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinResult, setPinResult] = useState<Serviceability | null>(null);
  const [reviewPage, setReviewPage] = useState(1);
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [reviewError, setReviewError] = useState('');
  const reviewsRef = useRef<HTMLDivElement>(null);

  const wished = useWishlist((s) => (product ? s.ids.includes(product._id) : false));
  const toggleWishlist = useWishlist((s) => s.toggle);

  // Reset per-product UI state when navigating between products.
  useEffect(() => {
    setImgIndex(0);
    setQty(1);
    setPinResult(null);
    setPinError('');
    setReviewPage(1);
    setReviewError('');
    setReviewTitle('');
    setReviewBody('');
    setRating(5);
  }, [slug]);

  useEffect(() => {
    if (!product) return;
    const variants = product.variants ?? [];
    const preferred = variants.find((v) => v.stock > 0) ?? variants[0];
    setSku(preferred?.sku ?? '');
    setQty(1);
    useRecentlyViewed.getState().add(product._id);
  }, [product]);

  const recentIds = useRecentlyViewed((s) => s.ids);
  const recentQuery = useQuery({
    queryKey: ['recent-products', recentIds.join(',')],
    queryFn: () => fetchProductsByIds(recentIds),
    enabled: recentIds.length > 0,
    staleTime: 60_000,
  });
  const recentProducts = useMemo(() => {
    if (!recentQuery.data || !product) return [];
    const map = new Map(recentQuery.data.map((p) => [p._id, p]));
    return recentIds
      .filter((id) => id !== product._id)
      .map((id) => map.get(id))
      .filter((p): p is Product => Boolean(p))
      .slice(0, 8);
  }, [recentQuery.data, recentIds, product]);

  const reviewsQuery = useQuery({
    queryKey: ['reviews', slug, reviewPage],
    queryFn: () => apiList<Review>(`/products/${slug}/reviews?page=${reviewPage}`),
    enabled: Boolean(slug) && Boolean(product),
  });

  const pinMutation = useMutation({
    mutationFn: (value: string) => api<Serviceability>(`/shipping/serviceability/${value}`),
    onSuccess: (res) => {
      setPinResult(res);
      setPinError('');
    },
    onError: (e) => {
      setPinResult(null);
      setPinError((e as Error).message || 'Could not check that PIN code.');
    },
  });

  const reviewMutation = useMutation({
    mutationFn: (body: { rating: number; title?: string; body: string }) =>
      api<Review>(`/products/${slug}/reviews`, { method: 'POST', body }),
    onSuccess: () => {
      setReviewTitle('');
      setReviewBody('');
      setRating(5);
      setReviewError('');
      setReviewPage(1);
      toast.success('Thank you — your review has been published.');
      void qc.invalidateQueries({ queryKey: ['reviews', slug] });
      void qc.invalidateQueries({ queryKey: ['product', slug] });
    },
    onError: (e) => setReviewError((e as Error).message || 'Could not submit your review.'),
  });

  if (q.isLoading) return <PageLoader label="Loading product…" />;

  if (q.isError || !product) {
    const notFound = q.error instanceof ApiError && q.error.status === 404;
    const categorySlug = product && typeof product.category === 'object' ? product.category.slug : '';
    return (
      <div className="container-x py-6">
        {notFound ? (
          <EmptyState
            icon={<PackageIcon className="h-8 w-8" />}
            title="We couldn't find that product"
            message="It may have been moved or is no longer available. Explore similar picks from the catalogue instead."
            action={
              <>
                <Link to="/shop" className="btn-primary">
                  Browse all products
                </Link>
                <Link to="/" className="btn-outline">
                  Go to homepage
                </Link>
              </>
            }
          />
        ) : (
          <ErrorState
            title="Could not load this product"
            message={(q.error as Error)?.message}
            onRetry={() => void q.refetch()}
          />
        )}
      </div>
    );
  }

  const category = typeof product.category === 'object' ? product.category : null;
  const categorySlug = category?.slug ?? '';
  const variants = product.variants ?? [];
  const variant = variants.find((v) => v.sku === sku);
  const images = product.images?.length ? product.images : [''];
  const pct = product.discountPercent || discountPct(product.price, product.compareAtPrice);
  const savings = product.compareAtPrice && product.compareAtPrice > product.price ? product.compareAtPrice - product.price : 0;
  const subLabel = product.subcategory ? product.subcategory.replace(/-/g, ' ') : '';
  const returnDays = product.returnDays ?? 7;
  const specs = product.specs ?? [];
  const reviewMeta: Meta = reviewsQuery.data?.meta ?? { page: 1, limit: REVIEWS_PER_PAGE, total: product.ratingCount ?? 0, pages: 1 };
  const reviews = reviewsQuery.data?.items ?? [];
  const inStockCount = variants.filter((v) => v.stock > 0).length;

  const addToCart = () => {
    if (!variant || variant.stock <= 0) {
      toast.info('Choose an available option first.');
      return;
    }
    const n = Math.min(qty, variant.stock);
    useCart.getState().add({ productId: product._id, sku: variant.sku, qty: n });
    const label = variantLabel(variant);
    toast.success(`${product.title}${label ? ` (${label})` : ''} added to cart`);
  };

  const buyNow = () => {
    if (!variant || variant.stock <= 0) {
      toast.info('Choose an available option first.');
      return;
    }
    useCart.getState().add({ productId: product._id, sku: variant.sku, qty: Math.min(qty, variant.stock) });
    nav('/checkout');
  };

  const checkPin = (e: FormEvent) => {
    e.preventDefault();
    const value = pin.trim();
    if (!isValidPincode(value)) {
      setPinError('Enter a valid 6-digit PIN code (first digit 1–9).');
      setPinResult(null);
      return;
    }
    setPinError('');
    pinMutation.mutate(value);
  };

  const submitReview = (e: FormEvent) => {
    e.preventDefault();
    if (reviewBody.trim().length < 5) {
      setReviewError('Write at least a few words about the product.');
      return;
    }
    setReviewError('');
    reviewMutation.mutate({
      rating,
      ...(reviewTitle.trim() ? { title: reviewTitle.trim() } : {}),
      body: reviewBody.trim(),
    });
  };

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    image: images.filter(Boolean).map((i) => (i.startsWith('http') ? i : `${window.location.origin}${i}`)),
    description: product.description,
    brand: { '@type': 'Brand', name: product.brand },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'INR',
      price: (product.price / 100).toFixed(2),
      availability: product.totalStock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    },
    ...(product.ratingCount > 0 ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: product.ratingAverage, reviewCount: product.ratingCount } } : {}),
  };

  return (
    <>
      <Seo
        title={`${product.title} — ${product.brand} | ShopZone`}
        description={
          product.description
            ? `${product.description.slice(0, 150)}${product.description.length > 150 ? '…' : ''} Buy at ${formatINR(product.price)} (incl. GST) on ShopZone.`
            : `Buy ${product.title} by ${product.brand} at ${formatINR(product.price)} on ShopZone.`
        }
        image={images[0]}
        type="product"
      />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <div className="container-x py-5 sm:py-8">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <Link to="/" className="hover:text-maroon">
            Home
          </Link>
          <ChevronRightIcon className="h-3.5 w-3.5" />
          <Link to="/shop" className="hover:text-maroon">
            Shop
          </Link>
          {category && (
            <>
              <ChevronRightIcon className="h-3.5 w-3.5" />
              <Link to={`/category/${category.slug}`} className="hover:text-maroon">
                {category.name}
              </Link>
            </>
          )}
          <ChevronRightIcon className="h-3.5 w-3.5" />
          <span className="truncate text-ink/80" aria-current="page">
            {product.title}
          </span>
        </nav>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-12">
          {/* ------------------------------- Gallery ------------------------------- */}
          <section aria-label="Product images" className="min-w-0">
            <div className="lg:sticky lg:top-[140px]">
              <div className="relative overflow-hidden rounded-3xl border border-line bg-raised">
                <ProductImage
                  src={images[imgIndex] ?? images[0]}
                  alt={`${product.title} — image ${imgIndex + 1} of ${images.length}`}
                  priority
                  className="aspect-[4/5] h-full w-full object-cover"
                />
                {pct >= 5 && (
                  <span className="badge absolute left-4 top-4 bg-maroon px-3 py-1 text-xs text-white shadow-sm">{pct}% off</span>
                )}
                {product.totalStock <= 0 && (
                  <span className="badge absolute right-4 top-4 bg-ink/85 px-3 py-1 text-xs text-white">Out of stock</span>
                )}
                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous image"
                      onClick={() => setImgIndex((i) => (i - 1 + images.length) % images.length)}
                      className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-surface/95 text-ink shadow-card transition-colors hover:bg-surface hover:text-maroon"
                    >
                      <ChevronLeftIcon className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next image"
                      onClick={() => setImgIndex((i) => (i + 1) % images.length)}
                      className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-surface/95 text-ink shadow-card transition-colors hover:bg-surface hover:text-maroon"
                    >
                      <ChevronRightIcon className="h-5 w-5" />
                    </button>
                    <span className="absolute bottom-3 right-3 rounded-full bg-ink/70 px-2.5 py-1 text-[11px] font-medium text-white">
                      {imgIndex + 1} / {images.length}
                    </span>
                  </>
                )}
              </div>

              {images.length > 1 && (
                <div className="no-scrollbar mt-3.5 flex gap-2.5 overflow-x-auto pb-1" role="tablist" aria-label="Product image thumbnails">
                  {images.map((img, i) => (
                    <button
                      key={`${img}-${i}`}
                      type="button"
                      role="tab"
                      aria-selected={i === imgIndex}
                      aria-label={`Show image ${i + 1}`}
                      onClick={() => setImgIndex(i)}
                      className={clsx(
                        'h-[74px] w-[62px] shrink-0 overflow-hidden rounded-xl border-2 bg-raised transition-all sm:h-[86px] sm:w-[72px]',
                        i === imgIndex ? 'border-maroon shadow-sm' : 'border-transparent opacity-75 hover:opacity-100',
                      )}
                    >
                      <ProductImage src={img} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* -------------------------------- Details ------------------------------- */}
          <section className="min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-saffron">{product.brand}</p>
                <h1 className="mt-1.5 font-display text-[26px] font-extrabold leading-tight tracking-tight text-ink sm:text-[32px]">{product.title}</h1>
              </div>
              <button
                type="button"
                aria-label={wished ? 'Remove from wishlist' : 'Add to wishlist'}
                aria-pressed={wished}
                onClick={() => void toggleWishlist(product._id)}
                className={clsx(
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors',
                  wished ? 'border-maroon/30 bg-maroon/[0.06] text-maroon' : 'border-line bg-surface text-ink/60 hover:border-maroon/40 hover:text-maroon',
                )}
              >
                <HeartIcon className="h-5 w-5" fill={wished ? 'currentColor' : 'none'} />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              {product.ratingCount > 0 ? (
                <button
                  type="button"
                  onClick={() => reviewsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                  className="flex items-center gap-2 rounded-full transition-opacity hover:opacity-80"
                  aria-label={`Rated ${product.ratingAverage.toFixed(1)} out of 5 from ${product.ratingCount} reviews. Jump to reviews.`}
                >
                  <Stars value={product.ratingAverage} count={product.ratingCount} size="md" />
                </button>
              ) : (
                <span className="text-xs text-muted">No customer reviews yet</span>
              )}
              {product.soldCount !== undefined && product.soldCount > 0 && (
                <span className="text-xs text-muted">{product.soldCount}+ bought recently</span>
              )}
              {subLabel && (
                <Link to={`/category/${categorySlug}?subcategory=${product.subcategory}`} className="text-xs font-medium capitalize text-maroon hover:underline">
                  {subLabel}
                </Link>
              )}
            </div>

            {/* Price */}
            <div className="mt-5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-display text-3xl font-extrabold text-ink">{formatINR(product.price)}</span>
                {savings > 0 && (
                  <>
                    <span className="text-base text-muted line-through">{formatINR(product.compareAtPrice!)}</span>
                    <span className="badge bg-ok/10 text-ok">{pct}% off</span>
                  </>
                )}
              </div>
              {savings > 0 && <p className="mt-1 text-sm font-medium text-ok">You save {formatINR(savings)} (inclusive of all taxes)</p>}
              <p className="mt-1.5 text-xs text-muted">
                Inclusive of all taxes{product.gstRate !== undefined ? ` · Includes ${product.gstRate}% GST` : ''}
                {product.hsnCode ? ` · HSN ${product.hsnCode}` : ''}
              </p>
            </div>

            {/* Variants */}
            <div className="mt-5">
              <VariantPicker
                product={product}
                value={sku}
                label={variants.some((v) => v.size) && !variants.some((v) => v.color) ? 'Select size' : variants.some((v) => v.color) && !variants.some((v) => v.size) ? 'Select colour' : 'Choose an option'}
                onChange={(next) => {
                  setSku(next);
                  const v = variants.find((x) => x.sku === next);
                  if (v) setQty((cur) => Math.min(Math.max(1, cur), Math.max(1, v.stock)));
                }}
              />
              {!variants.length && <p className="text-sm text-muted">This product is currently unavailable.</p>}
            </div>

            {/* Stock + quantity */}
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-3">
                <span className="text-[13px] font-medium text-ink/80">Quantity</span>
                <QtyStepper value={qty} onChange={setQty} max={Math.max(1, variant?.stock ?? 1)} />
              </div>
              {variant && variant.stock > 0 ? (
                variant.stock <= 5 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron/10 px-3 py-1 text-xs font-semibold text-[#a84817]">
                    <AlertIcon className="h-3.5 w-3.5" /> Only {variant.stock} left in stock
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-ok/10 px-3 py-1 text-xs font-semibold text-ok">
                    <CheckIcon className="h-3.5 w-3.5" /> In stock
                  </span>
                )
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-danger/10 px-3 py-1 text-xs font-semibold text-danger">Out of stock</span>
              )}
            </div>
            {inStockCount > 0 && variants.length > 1 && variant && variant.stock > 0 && variant.stock <= 5 && (
              <p className="mt-1.5 text-xs text-muted">Hurry — other options may be limited too.</p>
            )}

            {/* Actions */}
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button type="button" className="btn-primary btn-lg flex-1" disabled={!variant || variant.stock <= 0} onClick={addToCart}>
                <BagIcon className="h-[18px] w-[18px]" /> Add to Cart
              </button>
              <button type="button" className="btn-accent btn-lg flex-1" disabled={!variant || variant.stock <= 0} onClick={buyNow}>
                Buy Now
              </button>
            </div>
            {(!variant || variant.stock <= 0) && product.totalStock > 0 && (
              <p className="mt-2 text-xs text-muted">That option is sold out — choose another option above to continue.</p>
            )}

            {/* Delivery / PIN check */}
            <div className="mt-6 rounded-2xl border border-line bg-raised/50 p-4 sm:p-5">
              <h2 className="flex items-center gap-2 font-display text-[15px] font-bold text-ink">
                <MapPinIcon className="h-4 w-4 text-saffron" /> Check delivery
              </h2>
              <form onSubmit={checkPin} className="mt-3 flex flex-col gap-2.5 sm:flex-row" noValidate>
                <label htmlFor="pincode-check" className="sr-only">
                  Enter PIN code
                </label>
                <input
                  id="pincode-check"
                  className="input h-11 flex-1"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (pinError) setPinError('');
                  }}
                  placeholder="Enter 6-digit PIN code"
                  aria-invalid={pinError ? true : undefined}
                  aria-describedby={pinError ? 'pincode-error' : undefined}
                />
                <button type="submit" className="btn-soft h-11 shrink-0 px-5" disabled={pinMutation.isPending}>
                  {pinMutation.isPending && <Spinner className="h-4 w-4" />}
                  Check
                </button>
              </form>
              {pinError && (
                <p id="pincode-error" className="mt-2 text-xs font-medium text-danger" role="alert">
                  {pinError}
                </p>
              )}
              {pinResult && (
                <div className="mt-3 rounded-xl border border-line bg-surface p-3.5 text-sm" role="status">
                  {pinResult.serviceable ? (
                    <>
                      <p className="flex items-start gap-2 font-medium text-ink">
                        <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
                        Delivering to {pinResult.city ?? 'your area'}{pinResult.state ? `, ${pinResult.state}` : ''} — {pinResult.pincode}
                      </p>
                      <ul className="mt-2 space-y-1 pl-6 text-xs text-muted">
                        {pinResult.eta?.standard && (
                          <li>
                            Standard:{' '}
                            <span className="font-medium text-ink">
                              {pinResult.estimatedDays?.standard
                                ? `Expected by ${formatDeliveryDate(addBusinessDays(pinResult.estimatedDays.standard[1]))}`
                                : pinResult.eta.standard}
                            </span>
                            {pinResult.eta.standard ? ` · ${pinResult.eta.standard}` : ''}
                          </li>
                        )}
                        {pinResult.eta?.express && (
                          <li>
                            Express:{' '}
                            <span className="font-medium text-ink">
                              {pinResult.estimatedDays?.express
                                ? `Expected by ${formatDeliveryDate(addBusinessDays(pinResult.estimatedDays.express[1]))}`
                                : pinResult.eta.express}
                            </span>
                            {pinResult.eta.express ? ` · ${pinResult.eta.express}` : ''}
                          </li>
                        )}
                        <li>{pinResult.codAvailable ? 'Cash on Delivery available' : 'Prepaid orders only for this PIN code'}</li>
                      </ul>
                    </>
                  ) : (
                    <p className="flex items-start gap-2 font-medium text-danger">
                      <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
                      {pinResult.message || 'Sorry, we do not deliver to this PIN code yet.'}
                    </p>
                  )}
                </div>
              )}

              <ul className="mt-4 grid gap-3 text-xs text-muted sm:grid-cols-3">
                <li className="flex items-start gap-2">
                  <TruckIcon className="mt-0.5 h-4 w-4 shrink-0 text-maroon" />
                  <span>
                    <span className="block font-semibold text-ink">Free standard delivery</span> on orders of ₹999+
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <ReturnIcon className="mt-0.5 h-4 w-4 shrink-0 text-maroon" />
                  <span>
                    <span className="block font-semibold text-ink">{returnDays > 0 ? `${returnDays}-day returns` : 'No returns'}</span>
                    {returnDays > 0 ? 'on eligible items' : 'final sale item'}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0 text-maroon" />
                  <span>
                    <span className="block font-semibold text-ink">Secure payments</span> UPI, cards &amp; COD
                  </span>
                </li>
              </ul>
            </div>

            {/* Description */}
            {product.description && (
              <div className="mt-6">
                <h2 className="font-display text-lg font-bold text-ink">About this product</h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">{product.description}</p>
              </div>
            )}

            {/* Specs */}
            {specs.length > 0 && (
              <div className="mt-6">
                <h2 className="font-display text-lg font-bold text-ink">Product details</h2>
                <dl className="mt-3 overflow-hidden rounded-2xl border border-line bg-surface text-sm">
                  {specs.map((s, i) => (
                    <div key={`${s.label}-${i}`} className={clsx('grid grid-cols-[38%_1fr] gap-3 px-4 py-2.5', i > 0 && 'border-t border-line/70')}>
                      <dt className="text-muted">{s.label}</dt>
                      <dd className="font-medium text-ink">{s.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {product.tags && product.tags.length > 0 && (
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-muted">Tags:</span>
                {product.tags.slice(0, 10).map((t) => (
                  <Link key={t} to={`/search?q=${encodeURIComponent(t)}`} className="chip hover:border-maroon/40 hover:text-maroon">
                    {t}
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* -------------------------------- Reviews ------------------------------- */}
        <section ref={reviewsRef} className="mt-14 scroll-mt-36 border-t border-line pt-10 sm:mt-20" aria-labelledby="reviews-title">
          <div className="grid gap-8 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-12">
            <div>
              <p className="eyebrow mb-1.5">Customer voices</p>
              <h2 id="reviews-title" className="section-title">
                Ratings &amp; reviews
              </h2>
              <div className="mt-5 rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-end gap-3">
                  <span className="font-display text-5xl font-extrabold leading-none text-ink">
                    {product.ratingCount > 0 ? product.ratingAverage.toFixed(1) : '—'}
                  </span>
                  <div className="pb-1">
                    <Stars value={product.ratingAverage ?? 0} size="md" />
                    <p className="mt-1 text-xs text-muted">
                      {product.ratingCount > 0 ? `Based on ${product.ratingCount} review${product.ratingCount === 1 ? '' : 's'}` : 'Be the first to review'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5">
                <h3 className="font-display text-base font-bold text-ink">Share your experience</h3>
                {user ? (
                  <form onSubmit={submitReview} className="mt-3 space-y-3" noValidate>
                    <div>
                      <span className="label">Your rating</span>
                      <StarInput value={rating} onChange={setRating} />
                    </div>
                    <div>
                      <label htmlFor="review-title" className="label">
                        Headline <span className="font-normal text-muted">(optional)</span>
                      </label>
                      <input
                        id="review-title"
                        className="input"
                        value={reviewTitle}
                        onChange={(e) => setReviewTitle(e.target.value)}
                        maxLength={120}
                        placeholder="Sum it up in a few words"
                      />
                    </div>
                    <div>
                      <label htmlFor="review-body" className="label">
                        Your review
                      </label>
                      <textarea
                        id="review-body"
                        className="input"
                        rows={4}
                        value={reviewBody}
                        onChange={(e) => setReviewBody(e.target.value)}
                        maxLength={2000}
                        placeholder="What did you like or dislike? How was the quality?"
                        aria-invalid={reviewError ? true : undefined}
                      />
                    </div>
                    {reviewError && (
                      <p className="text-xs font-medium text-danger" role="alert">
                        {reviewError}
                      </p>
                    )}
                    <button type="submit" className="btn-primary w-full" disabled={reviewMutation.isPending}>
                      {reviewMutation.isPending && <Spinner className="h-4 w-4" />}
                      Submit review
                    </button>
                    <p className="text-[11px] text-muted">Reviews are public and show your first name as on your account.</p>
                  </form>
                ) : (
                  <div className="mt-3 rounded-2xl border border-dashed border-line bg-raised/50 p-4 text-sm text-muted">
                    <p>Sign in to rate this product and share your experience with other shoppers.</p>
                    <Link to={`/login?next=${encodeURIComponent(`/product/${slug}`)}`} className="btn-outline btn-sm mt-3">
                      Sign in to review
                    </Link>
                  </div>
                )}
              </div>
            </div>

            <div>
              {reviewsQuery.isLoading ? (
                <div className="space-y-4">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="rounded-2xl border border-line bg-surface p-5">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="mt-3 h-4 w-48" />
                      <Skeleton className="mt-2 h-16 w-full" />
                    </div>
                  ))}
                </div>
              ) : reviewsQuery.isError ? (
                <ErrorState title="Could not load reviews" onRetry={() => void reviewsQuery.refetch()} />
              ) : reviews.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-line bg-raised/40 px-6 py-12 text-center">
                  <p className="font-display text-lg font-bold text-ink">No reviews yet</p>
                  <p className="mt-1.5 text-sm text-muted">Have you tried this product? Be the first to share your thoughts.</p>
                </div>
              ) : (
                <>
                  <ul className="space-y-4">
                    {reviews.map((r) => (
                      <li key={r._id} className="rounded-2xl border border-line bg-surface p-5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-maroon/10 font-display text-sm font-bold text-maroon" aria-hidden="true">
                              {r.userName?.trim().charAt(0).toUpperCase() || 'S'}
                            </span>
                            <div>
                              <p className="text-sm font-semibold text-ink">{r.userName}</p>
                              <p className="text-[11px] text-muted">{formatDate(r.createdAt)}</p>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <Stars value={r.rating} />
                            {r.verifiedPurchase && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-ok/10 px-2 py-0.5 text-[10px] font-semibold text-ok">
                                <CheckIcon className="h-3 w-3" /> Verified purchase
                              </span>
                            )}
                          </div>
                        </div>
                        {r.title && <h3 className="mt-3 font-display text-[15px] font-bold text-ink">{r.title}</h3>}
                        <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-muted">{r.body}</p>
                      </li>
                    ))}
                  </ul>
                  {reviewMeta.pages > 1 && (
                    <div className="mt-6 flex items-center justify-center gap-2">
                      <button type="button" className="btn-outline btn-sm" disabled={reviewPage <= 1} onClick={() => setReviewPage((p) => p - 1)}>
                        <ChevronLeftIcon className="h-4 w-4" /> Newer
                      </button>
                      <span className="px-2 text-xs text-muted">
                        Page {reviewMeta.page} of {reviewMeta.pages}
                      </span>
                      <button type="button" className="btn-outline btn-sm" disabled={reviewPage >= reviewMeta.pages} onClick={() => setReviewPage((p) => p + 1)}>
                        Older <ChevronRightIcon className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      </div>

      {related.length > 0 && (
        <ProductRail
          eyebrow="You may also like"
          title="More from this aisle"
          products={related}
          viewAllTo={categorySlug ? `/category/${categorySlug}` : '/shop'}
          viewAllLabel={category ? `All ${category.name}` : 'View all'}
        />
      )}
      {recentProducts.length > 0 && <ProductRail eyebrow="Pick up where you left off" title="Recently viewed" products={recentProducts} />}
    </>
  );
}
