import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AmountSummary } from '../components/AmountSummary';
import { BagIcon, LockIcon, ReturnIcon, TagIcon, TrashIcon, TruckIcon } from '../components/Icons';
import { ProductImage } from '../components/ProductImage';
import { QtyStepper } from '../components/QtyStepper';
import { Seo } from '../components/Seo';
import { Skeleton } from '../components/Skeleton';
import { EmptyState, ErrorState, Spinner } from '../components/StateViews';
import { usePricedCart } from '../hooks/usePricedCart';
import { formatINR } from '../lib/format';
import { useCart } from '../store/cart';
import { useCheckout } from '../store/checkout';
import { toast } from '../store/ui';
import { useWishlist } from '../store/wishlist';

const DEMO_COUPONS = [
  { code: 'WELCOME10', hint: '10% off, up to ₹300' },
  { code: 'FIRST100', hint: '₹100 off orders of ₹499+' },
  { code: 'SAVE500', hint: '₹500 off orders of ₹2,999+' },
  { code: 'FESTIVE15', hint: '15% off, up to ₹1,500' },
];

export default function Cart() {
  const nav = useNavigate();
  const items = useCart((s) => s.items);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');

  const pricedQuery = usePricedCart({ couponCode: appliedCoupon || undefined, shippingMethod: 'standard' });
  const priced = pricedQuery.data;
  const lines = priced?.lines ?? [];
  const hasBlockingIssues = Boolean(priced && priced.issues.length > 0);
  const couponFailed = Boolean(appliedCoupon && priced && !priced.coupon && priced.couponError);

  const applyCoupon = (e: FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      toast.info('Enter a coupon code first.');
      return;
    }
    setAppliedCoupon(code);
    setCouponInput(code);
  };

  const removeCoupon = () => {
    setAppliedCoupon('');
    setCouponInput('');
  };

  const proceed = () => {
    if (!priced || !priced.lines.length || hasBlockingIssues) return;
    const checkout = useCheckout.getState();
    checkout.set({ coupon: priced.coupon?.code ?? '' });
    nav('/checkout');
  };

  const moveToWishlist = async (productId: string, sku: string) => {
    const wish = useWishlist.getState();
    if (!wish.ids.includes(productId)) await wish.toggle(productId);
    useCart.getState().remove(productId, sku);
    toast.success('Moved to your wishlist.');
  };

  return (
    <>
      <Seo title="Your Cart | ShopZone" description="Review the items in your ShopZone cart, apply a coupon and proceed to secure checkout." />
      <div className="border-b border-line bg-raised/70">
        <div className="container-x py-7 sm:py-9">
          <p className="eyebrow mb-1.5">Almost there</p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Shopping cart</h1>
        </div>
      </div>

      <div className="container-x py-8">
        {items.length === 0 ? (
          <EmptyState
            icon={<BagIcon className="h-8 w-8" />}
            title="Your cart is empty"
            message="Looks like you haven't added anything yet. Explore trending picks, today's deals and everyday essentials."
            action={
              <>
                <Link to="/shop" className="btn-primary">
                  Start shopping
                </Link>
                <Link to="/shop?sort=discount" className="btn-outline">
                  See today&apos;s deals
                </Link>
              </>
            }
          />
        ) : (
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_390px]">
            <div className="min-w-0">
              {priced && !hasBlockingIssues && priced.freeShippingGap > 0 && (
                <div className="mb-4 flex items-center gap-3 rounded-2xl border border-copper/25 bg-copper/[0.07] px-4 py-3 text-sm text-[#7f3413]">
                  <TruckIcon className="h-5 w-5 shrink-0" />
                  <p>
                    Add <span className="font-semibold">{formatINR(priced.freeShippingGap)}</span> more to get{' '}
                    <span className="font-semibold">free standard delivery</span> on this order.
                  </p>
                </div>
              )}
              {priced && !hasBlockingIssues && priced.freeShippingGap === 0 && priced.subtotal > 0 && (
                <div className="mb-4 flex items-center gap-3 rounded-2xl border border-ok/20 bg-ok/[0.06] px-4 py-3 text-sm text-ok">
                  <TruckIcon className="h-5 w-5 shrink-0" />
                  <p className="font-medium">Free standard delivery is applied to this order.</p>
                </div>
              )}

              {pricedQuery.isError && !priced ? (
                <ErrorState
                  title="Could not load your cart"
                  message={(pricedQuery.error as Error).message}
                  onRetry={() => void pricedQuery.refetch()}
                />
              ) : (
                <div className="overflow-hidden rounded-2xl border border-line bg-surface">
                  <div className="hidden grid-cols-[minmax(0,1fr)_130px_120px] items-center gap-4 border-b border-line bg-raised/60 px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted sm:grid">
                    <span>Item</span>
                    <span className="text-center">Quantity</span>
                    <span className="text-right">Subtotal</span>
                  </div>

                  {!priced && pricedQuery.isLoading ? (
                    <div className="divide-y divide-line">
                      {[0, 1].map((i) => (
                        <div key={i} className="flex gap-4 p-5">
                          <Skeleton className="h-28 w-24 rounded-xl" />
                          <div className="flex-1 space-y-2.5">
                            <Skeleton className="h-3 w-20" />
                            <Skeleton className="h-4 w-2/3" />
                            <Skeleton className="h-4 w-24" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <ul className="divide-y divide-line">
                      {lines.map((l) => (
                        <li key={`${l.productId}:${l.sku}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 p-4 sm:grid-cols-[minmax(0,1fr)_130px_120px] sm:gap-5 sm:p-5">
                          <div className="col-span-2 flex min-w-0 items-start gap-4 sm:col-span-1">
                            <Link to={`/product/${l.slug}`} className="block h-[104px] w-[84px] shrink-0 overflow-hidden rounded-xl border border-line bg-raised sm:h-24 sm:w-20">
                              <ProductImage src={l.image} alt={l.title} className="h-full w-full object-cover" />
                            </Link>
                            <div className="min-w-0">
                              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">{l.brand}</p>
                              <Link to={`/product/${l.slug}`} className="mt-0.5 line-clamp-2 text-sm font-semibold leading-snug text-ink hover:text-royal">
                                {l.title}
                              </Link>
                              {l.variantLabel && <p className="mt-1 text-xs text-muted">Option: {l.variantLabel}</p>}
                              <p className="mt-1.5 text-sm font-semibold text-ink">
                                {formatINR(l.unitPrice)}
                                <span className="ml-1.5 text-[11px] font-normal text-muted">incl. {l.gstRate}% GST</span>
                              </p>
                              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                                <button
                                  type="button"
                                  onClick={() => useCart.getState().remove(l.productId, l.sku)}
                                  className="inline-flex items-center gap-1 font-medium text-muted transition-colors hover:text-danger"
                                >
                                  <TrashIcon className="h-3.5 w-3.5" /> Remove
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void moveToWishlist(l.productId, l.sku)}
                                  className="font-medium text-muted transition-colors hover:text-royal"
                                >
                                  Move to wishlist
                                </button>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 sm:justify-center">
                            <QtyStepper
                              value={l.qty}
                              min={1}
                              max={Math.max(1, l.stock)}
                              size="sm"
                              label={`Quantity for ${l.title}`}
                              onChange={(v) => useCart.getState().setQty(l.productId, l.sku, v)}
                            />
                            {l.stock <= 5 && <span className="text-[11px] font-medium text-copper sm:hidden">Only {l.stock} left</span>}
                          </div>
                          <div className="text-right">
                            <p className="font-display text-base font-bold tabular-nums text-ink sm:text-[15px]">{formatINR(l.lineTotal)}</p>
                            {l.qty > 1 && <p className="text-[11px] text-muted">{formatINR(l.unitPrice)} each</p>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  {hasBlockingIssues && (
                    <div className="border-t border-danger/20 bg-danger/[0.04] px-5 py-3 text-xs text-danger">
                      Some items in your cart changed. Updating your cart — please review it and try again.
                    </div>
                  )}
                  {pricedQuery.isFetching && priced && (
                    <div className="flex items-center gap-2 border-t border-line bg-raised/40 px-5 py-2 text-xs text-muted" role="status">
                      <Spinner className="h-3.5 w-3.5 text-royal" /> Updating prices…
                    </div>
                  )}
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <Link to="/shop" className="btn-ghost btn-sm text-royal">
                  ← Continue shopping
                </Link>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <ReturnIcon className="h-4 w-4 text-royal" /> Easy returns
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <LockIcon className="h-4 w-4 text-royal" /> Secure checkout
                  </span>
                </div>
              </div>
            </div>

            {/* Summary */}
            <aside className="space-y-4 lg:sticky lg:top-[140px]" aria-label="Order summary">
              {!priced ? (
                <div className="rounded-2xl border border-line bg-surface p-6">
                  <Skeleton className="h-5 w-32" />
                  <div className="mt-4 space-y-3">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-9 w-full" />
                  </div>
                </div>
              ) : (
                <>
                  <AmountSummary
                    subtotal={priced.subtotal}
                    discount={priced.discount}
                    shipping={priced.shipping}
                    total={priced.total}
                    gstBreakdown={priced.gstBreakdown}
                    couponCode={priced.coupon?.code}
                    freeShippingGap={priced.freeShippingGap}
                    shippingMethod={priced.shippingMethod}
                    footer={
                      <div className="space-y-3">
                        <button
                          type="button"
                          className="btn-primary btn-lg w-full"
                          disabled={!lines.length || hasBlockingIssues || pricedQuery.isFetching}
                          onClick={proceed}
                        >
                          {pricedQuery.isFetching ? <Spinner className="h-4 w-4" /> : <LockIcon className="h-4 w-4" />}
                          Proceed to checkout
                        </button>
                        <p className="text-center text-[11px] text-muted">
                          You&apos;ll confirm your address and payment method on the next step.
                        </p>
                      </div>
                    }
                  />

                  {/* Coupon */}
                  <div className="rounded-2xl border border-line bg-surface p-5">
                    <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                      <TagIcon className="h-4 w-4 text-copper" /> Coupons
                    </h2>
                    {priced.coupon ? (
                      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-ok/25 bg-ok/[0.06] px-3.5 py-2.5">
                        <div>
                          <p className="text-sm font-semibold text-ok">{priced.coupon.code} applied</p>
                          <p className="text-xs text-ok/80">{priced.coupon.description || `You saved ${formatINR(priced.discount)}`}</p>
                        </div>
                        <button type="button" onClick={removeCoupon} className="text-xs font-semibold text-ink/70 underline-offset-2 hover:text-danger hover:underline">
                          Remove
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={applyCoupon} className="mt-3 flex gap-2" noValidate>
                        <label htmlFor="cart-coupon" className="sr-only">
                          Coupon code
                        </label>
                        <input
                          id="cart-coupon"
                          className="input h-10 flex-1 uppercase placeholder:normal-case"
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value)}
                          placeholder="Enter coupon code"
                          autoComplete="off"
                          aria-invalid={couponFailed ? true : undefined}
                        />
                        <button type="submit" className="btn-soft h-10 shrink-0 px-4" disabled={pricedQuery.isFetching}>
                          Apply
                        </button>
                      </form>
                    )}
                    {couponFailed && (
                      <p className="mt-2 text-xs font-medium text-danger" role="alert">
                        {priced.couponError}
                      </p>
                    )}
                    {!priced.coupon && (
                      <div className="mt-3.5 border-t border-line/70 pt-3">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-muted">Demo coupons</p>
                        <div className="mt-2 grid gap-2">
                          {DEMO_COUPONS.map((c) => (
                            <button
                              key={c.code}
                              type="button"
                              title={c.hint}
                              onClick={() => {
                                setCouponInput(c.code);
                                setAppliedCoupon(c.code);
                              }}
                              className="group flex items-center justify-between gap-3 rounded-xl border border-dashed border-royal/25 bg-royal/[0.02] px-3 py-2 text-left transition-colors hover:border-royal/50 hover:bg-royal/[0.05]"
                            >
                              <span className="min-w-0">
                                <span className="block font-mono text-[12px] font-bold tracking-[0.05em] text-royal">{c.code}</span>
                                <span className="mt-0.5 block truncate text-[11px] text-muted">{c.hint}</span>
                              </span>
                              <span className="shrink-0 rounded-lg bg-surface px-2 py-1 text-[10px] font-semibold text-royal shadow-sm ring-1 ring-line transition-colors group-hover:bg-royal group-hover:text-white group-hover:ring-royal">
                                Apply
                              </span>
                            </button>
                          ))}
                        </div>
                        <p className="mt-2 text-[11px] leading-relaxed text-muted">Tap a code to apply it. Demo codes have no real cash value.</p>
                      </div>
                    )}
                  </div>
                </>
              )}
            </aside>
          </div>
        )}
      </div>
    </>
  );
}
