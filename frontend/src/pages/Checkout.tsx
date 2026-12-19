import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AddressForm } from '../components/AddressForm';
import { AmountSummary } from '../components/AmountSummary';
import {
  AlertIcon,
  ArrowLeftIcon,
  BanknoteIcon,
  CheckIcon,
  CreditCardIcon,
  LockIcon,
  MapPinIcon,
  PackageIcon,
  ShieldIcon,
  SmartphoneIcon,
  TagIcon,
  TruckIcon,
} from '../components/Icons';
import { OrderItemsList } from '../components/OrderItemsList';
import { Seo } from '../components/Seo';
import { EmptyState, Spinner } from '../components/StateViews';
import { usePricedCart } from '../hooks/usePricedCart';
import { ApiError, api } from '../lib/api';
import { formatDate, formatINR, gatewayBadge, paymentMethodLabel, statusLabel } from '../lib/format';
import { useAuth } from '../store/auth';
import { useCart } from '../store/cart';
import { useCheckout } from '../store/checkout';
import { toast } from '../store/ui';
import type { Address, ApiConfig, Order } from '../types';

const STEPS = ['Review', 'Address', 'Delivery', 'Payment'] as const;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const UPI_RE = /^[\w.-]{2,}@[a-zA-Z]{2,}$/;

function shippingPayload(a: Address) {
  return {
    ...(a.label?.trim() ? { label: a.label.trim() } : {}),
    fullName: a.fullName.trim(),
    line1: a.line1.trim(),
    ...(a.line2?.trim() ? { line2: a.line2.trim() } : {}),
    city: a.city.trim(),
    state: a.state,
    postalCode: a.postalCode.trim(),
    country: 'IN',
    phone: a.phone,
  };
}

function formatAddressLines(a: Address) {
  return [a.line1, a.line2, `${a.city}, ${a.state} ${a.postalCode}`].filter(Boolean);
}

export default function Checkout() {
  const qc = useQueryClient();
  const [sp, setSp] = useSearchParams();
  const items = useCart((s) => s.items);
  const user = useAuth((s) => s.user);
  const checkout = useCheckout();

  const [step, setStep] = useState(1);
  const [placed, setPlaced] = useState<Order | null>(null);
  const [couponInput, setCouponInput] = useState(checkout.coupon || '');
  const [emailError, setEmailError] = useState('');
  const [addrError, setAddrError] = useState('');
  const [savedId, setSavedId] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const [saveToAccount, setSaveToAccount] = useState(true);
  const [savingAddr, setSavingAddr] = useState(false);
  const [payMethod, setPayMethod] = useState<'upi' | 'card' | 'cod' | 'stripe'>('upi');
  const [upiId, setUpiId] = useState('');
  const [cardLast4, setCardLast4] = useState('');
  const [payFieldError, setPayFieldError] = useState('');
  const [payError, setPayError] = useState<{ message: string; code?: string } | null>(null);

  const configQuery = useQuery({
    queryKey: ['auth-config'],
    queryFn: () => api<ApiConfig>('/auth/config'),
    staleTime: Infinity,
  });
  const pricedQuery = usePricedCart({ couponCode: checkout.coupon || undefined, shippingMethod: checkout.method });
  const priced = pricedQuery.data;
  const lines = priced?.lines ?? [];
  const hasBlockingIssues = Boolean(priced && priced.issues.length > 0);
  const couponFailed = Boolean(checkout.coupon && priced && !priced.coupon && priced.couponError);
  const stripeEnabled = Boolean(configQuery.data?.stripeEnabled);
  const cancelledFromStripe = sp.get('cancelled') === '1';

  // Prefill email / saved address selection.
  useEffect(() => {
    if (!useCheckout.getState().email && user?.email) useCheckout.getState().set({ email: user.email });
  }, [user?.email]);

  useEffect(() => {
    const addrs = user?.addresses ?? [];
    if (savedId || !addrs.length) return;
    const current = useCheckout.getState().address;
    const match = current ? addrs.find((a) => a.postalCode === current.postalCode && a.line1 === current.line1) : undefined;
    setSavedId(match?._id ?? addrs.find((a) => a.isDefault)?._id ?? addrs[0]._id ?? '');
  }, [user, savedId]);

  useEffect(() => {
    setCouponInput(useCheckout.getState().coupon || '');
  }, [checkout.coupon]);

  const placeMutation = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<{ order: Order; replayed: boolean }>('/checkout/place', { method: 'POST', body }),
    onSuccess: (res) => {
      useCart.getState().clear();
      useCheckout.getState().reset();
      setPlaced(res.order);
      setPayError(null);
      toast.success(res.replayed ? 'Showing your existing order confirmation.' : 'Order placed successfully.');
      void qc.invalidateQueries({ queryKey: ['orders'] });
      void qc.invalidateQueries({ queryKey: ['priced-cart'] });
      void qc.invalidateQueries({ queryKey: ['home'] });
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    onError: (e) => {
      const err = e as ApiError;
      setPayError({ message: err.details?.[0]?.message || err.message || 'Could not place your order.', code: err.code });
      void pricedQuery.refetch();
    },
  });

  const stripeMutation = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<{ url: string; orderNumber: string; orderId: string }>('/checkout/session', { method: 'POST', body }),
    onSuccess: (res) => {
      window.location.assign(res.url);
    },
    onError: (e) => {
      const err = e as ApiError;
      setPayError({ message: err.details?.[0]?.message || err.message || 'Could not start Stripe checkout.', code: err.code });
      void pricedQuery.refetch();
    },
  });

  const busy = placeMutation.isPending || stripeMutation.isPending;

  /* ------------------------------ Order placed ------------------------------ */
  if (placed) {
    return <OrderConfirmation order={placed} signedIn={Boolean(user)} />;
  }

  /* ------------------------------- Empty cart ------------------------------- */
  if (!items.length) {
    return (
      <>
        <Seo title="Checkout | ShopZone" description="Secure checkout on ShopZone." />
        <div className="container-x py-10">
          <EmptyState
            icon={<PackageIcon className="h-8 w-8" />}
            title="Your cart is empty"
            message="Add something you love before heading to checkout."
            action={
              <Link to="/shop" className="btn-primary">
                Start shopping
              </Link>
            }
          />
        </div>
      </>
    );
  }

  const savedAddresses = user?.addresses ?? [];
  const showForm = showNewForm || savedAddresses.length === 0;

  const applyCoupon = (e: FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      toast.info('Enter a coupon code first.');
      return;
    }
    setCouponInput(code);
    checkout.set({ coupon: code });
  };

  const removeCoupon = () => {
    setCouponInput('');
    checkout.set({ coupon: '' });
  };

  const validateEmail = () => {
    const ok = EMAIL_RE.test(checkout.email.trim());
    setEmailError(ok ? '' : 'Enter a valid email address so we can send your order confirmation.');
    return ok;
  };

  const continueFromSaved = () => {
    setAddrError('');
    if (!validateEmail()) return;
    const chosen = savedAddresses.find((a) => a._id === savedId);
    if (!chosen) {
      setAddrError('Select a saved address or add a new one.');
      return;
    }
    checkout.set({ address: chosen });
    setStep(3);
  };

  const submitNewAddress = async (addr: Address) => {
    setAddrError('');
    if (!validateEmail()) return;
    setSavingAddr(true);
    let finalAddress: Address = addr;
    try {
      if (user && saveToAccount) {
        const r = await api<{ addresses: Address[] }>('/account/addresses', {
          method: 'POST',
          body: { ...shippingPayload(addr), isDefault: Boolean(addr.isDefault) },
        });
        const created = r.addresses[r.addresses.length - 1];
        useAuth.getState().setUser({ ...user, addresses: r.addresses });
        if (created) finalAddress = created;
      }
      checkout.set({ address: finalAddress });
      setShowNewForm(false);
      setStep(3);
    } catch (e) {
      setAddrError((e as Error).message || 'Could not save your address.');
    } finally {
      setSavingAddr(false);
    }
  };

  const submitPayment = (e: FormEvent) => {
    e.preventDefault();
    setPayError(null);
    const addr = checkout.address;
    if (!addr) {
      setStep(2);
      return;
    }
    if (!validateEmail()) {
      setStep(2);
      return;
    }
    if (payMethod === 'upi' && !UPI_RE.test(upiId.trim())) {
      setPayFieldError('Enter a valid UPI ID like name@bank.');
      return;
    }
    if (payMethod === 'card' && !/^\d{4}$/.test(cardLast4.trim())) {
      setPayFieldError('Enter the last 4 digits of the demo card.');
      return;
    }
    setPayFieldError('');
    const base = {
      items,
      couponCode: checkout.coupon || undefined,
      shippingMethod: checkout.method,
      email: checkout.email.trim().toLowerCase(),
      shippingAddress: shippingPayload(addr),
    };
    if (payMethod === 'stripe') {
      stripeMutation.mutate(base);
      return;
    }
    placeMutation.mutate({
      ...base,
      paymentMethod: payMethod,
      ...(payMethod === 'upi' ? { upiId: upiId.trim() } : {}),
      ...(payMethod === 'card' ? { cardLast4: cardLast4.trim() } : {}),
      idempotencyKey: useCheckout.getState().newAttempt(),
    });
  };

  const subtotalAfterDiscount = priced ? priced.subtotal - priced.discount : 0;
  const standardFree = priced ? subtotalAfterDiscount >= priced.freeShippingThreshold : false;

  const summary = priced ? (
    <AmountSummary
      subtotal={priced.subtotal}
      discount={priced.discount}
      shipping={priced.shipping}
      total={priced.total}
      gstBreakdown={priced.gstBreakdown}
      couponCode={priced.coupon?.code}
      freeShippingGap={checkout.method === 'standard' ? priced.freeShippingGap : undefined}
      shippingMethod={priced.shippingMethod}
    />
  ) : (
    <div className="rounded-2xl border border-line bg-surface p-6" role="status" aria-label="Loading price details">
      <div className="skeleton h-5 w-32" />
      <div className="mt-4 space-y-3">
        <div className="skeleton h-4 w-full" />
        <div className="skeleton h-4 w-full" />
        <div className="skeleton h-9 w-full" />
      </div>
    </div>
  );

  return (
    <>
      <Seo title="Secure Checkout | ShopZone" description="Complete your ShopZone order with UPI, card, Stripe test mode or Cash on Delivery." />
      <div className="border-b border-line bg-raised/70">
        <div className="container-x py-6 sm:py-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow mb-1.5">Secure checkout</p>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Complete your order</h1>
            </div>
            <p className="inline-flex items-center gap-1.5 text-xs text-muted">
              <LockIcon className="h-4 w-4 text-maroon" /> Encrypted &amp; secure
            </p>
          </div>

          {/* Stepper */}
          <ol className="mt-6 flex items-center gap-1.5 overflow-x-auto pb-1 sm:gap-3" aria-label="Checkout progress">
            {STEPS.map((label, idx) => {
              const n = idx + 1;
              const done = n < step;
              const current = n === step;
              return (
                <li key={label} className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-3">
                  <button
                    type="button"
                    disabled={!done}
                    onClick={() => done && setStep(n)}
                    aria-current={current ? 'step' : undefined}
                    className={clsx(
                      'flex shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-2.5 text-left text-xs font-semibold transition-colors sm:pr-3',
                      current && 'text-ink',
                      done && 'text-maroon hover:bg-maroon/[0.05]',
                      !current && !done && 'cursor-default text-muted/70',
                    )}
                  >
                    <span
                      className={clsx(
                        'flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold',
                        current && 'bg-maroon text-white',
                        done && 'bg-maroon/10 text-maroon',
                        !current && !done && 'bg-ink/[0.06] text-muted',
                      )}
                    >
                      {done ? <CheckIcon className="h-3.5 w-3.5" /> : n}
                    </span>
                    <span className="whitespace-nowrap">{label}</span>
                  </button>
                  {idx < STEPS.length - 1 && <span className={clsx('h-px min-w-[10px] flex-1', done ? 'bg-maroon/30' : 'bg-line')} aria-hidden="true" />}
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      <div className="container-x py-7 sm:py-9">
        {cancelledFromStripe && step < 4 && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-saffron/30 bg-saffron/[0.07] px-4 py-3 text-sm text-[#8f3d14]" role="status">
            <p>Your Stripe checkout was cancelled and no payment was taken. You can try again whenever you&apos;re ready.</p>
            <button type="button" onClick={() => setSp({}, { replace: true })} className="text-xs font-semibold underline underline-offset-2">
              Dismiss
            </button>
          </div>
        )}

        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_390px]">
          <div className="min-w-0">
            {/* ------------------------------ Step 1: Review ------------------------------ */}
            {step === 1 && (
              <section className="card p-5 sm:p-6" aria-labelledby="step-review">
                <div className="flex items-center justify-between gap-3">
                  <h2 id="step-review" className="font-display text-xl font-bold text-ink">
                    Review your items
                  </h2>
                  <Link to="/cart" className="text-xs font-semibold text-maroon underline-offset-4 hover:underline">
                    Edit cart
                  </Link>
                </div>

                {pricedQuery.isLoading && !priced ? (
                  <div className="mt-5 space-y-4">
                    {[0, 1].map((i) => (
                      <div key={i} className="flex gap-3">
                        <div className="skeleton h-16 w-14" />
                        <div className="flex-1 space-y-2">
                          <div className="skeleton h-4 w-2/3" />
                          <div className="skeleton h-3 w-1/3" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : pricedQuery.isError && !priced ? (
                  <div className="mt-4 rounded-xl bg-danger/[0.06] px-4 py-3 text-sm text-danger" role="alert">
                    We couldn&apos;t price your cart right now. Refresh the page or return to your cart.
                  </div>
                ) : priced ? (
                  <>
                    <div className="mt-5">
                      <OrderItemsList
                        items={lines.map((l) => ({
                          product: l.productId,
                          sku: l.sku,
                          title: l.title,
                          brand: l.brand,
                          image: l.image,
                          variantLabel: l.variantLabel,
                          unitPrice: l.unitPrice,
                          qty: l.qty,
                          gstRate: l.gstRate,
                        }))}
                      />
                    </div>

                    {hasBlockingIssues && (
                      <div className="mt-4 rounded-xl border border-danger/25 bg-danger/[0.05] px-4 py-3 text-sm text-danger" role="alert">
                        Some items changed availability. <Link to="/cart" className="font-semibold underline">Review your cart</Link> before continuing.
                      </div>
                    )}

                    {/* Coupon */}
                    <div className="mt-6 border-t border-line pt-5">
                      <h3 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                        <TagIcon className="h-4 w-4 text-saffron" /> Have a coupon?
                      </h3>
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
                          <label htmlFor="checkout-coupon" className="sr-only">
                            Coupon code
                          </label>
                          <input
                            id="checkout-coupon"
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
                    </div>

                    <div className="mt-6 flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
                      <Link to="/cart" className="btn-ghost btn-sm text-maroon">
                        <ArrowLeftIcon className="h-4 w-4" /> Back to cart
                      </Link>
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={hasBlockingIssues || !lines.length || pricedQuery.isFetching}
                        onClick={() => setStep(2)}
                      >
                        Continue to address
                      </button>
                    </div>
                  </>
                ) : null}
              </section>
            )}

            {/* ------------------------------ Step 2: Address ----------------------------- */}
            {step === 2 && (
              <section className="card p-5 sm:p-6" aria-labelledby="step-address">
                <h2 id="step-address" className="font-display text-xl font-bold text-ink">
                  Delivery details
                </h2>
                <p className="mt-1 text-sm text-muted">We deliver across India. Enter a valid 10-digit mobile number and 6-digit PIN code.</p>

                <div className="mt-5">
                  <label htmlFor="checkout-email" className="label">
                    Email for order updates
                  </label>
                  <input
                    id="checkout-email"
                    type="email"
                    autoComplete="email"
                    className="input sm:max-w-md"
                    value={checkout.email}
                    onChange={(e) => {
                      checkout.set({ email: e.target.value });
                      if (emailError) setEmailError('');
                    }}
                    placeholder="you@example.com"
                    aria-invalid={emailError ? true : undefined}
                    aria-describedby={emailError ? 'checkout-email-error' : undefined}
                  />
                  {emailError ? (
                    <p id="checkout-email-error" className="field-error" role="alert">
                      {emailError}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-muted">Your invoice and delivery updates will be sent here.</p>
                  )}
                </div>

                {savedAddresses.length > 0 && (
                  <div className="mt-6">
                    <h3 className="mb-2.5 text-[13px] font-semibold text-ink/80">Saved addresses</h3>
                    <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Saved addresses">
                      {savedAddresses.map((a) => {
                        const active = !showForm && savedId === a._id;
                        return (
                          <label
                            key={a._id}
                            className={clsx(
                              'relative flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors',
                              active ? 'border-maroon bg-maroon/[0.03] ring-1 ring-maroon/15' : 'border-line bg-surface hover:border-maroon/30',
                            )}
                          >
                            <input
                              type="radio"
                              name="saved-address"
                              className="sr-only"
                              checked={active}
                              onChange={() => {
                                setSavedId(a._id ?? '');
                                setShowNewForm(false);
                                setAddrError('');
                              }}
                            />
                            <span
                              className={clsx(
                                'mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border',
                                active ? 'border-maroon bg-maroon' : 'border-line bg-surface',
                              )}
                              aria-hidden="true"
                            >
                              {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                            </span>
                            <span className="min-w-0 text-sm">
                              <span className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-ink">{a.fullName}</span>
                                {a.label && <span className="rounded-full bg-raised px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted">{a.label}</span>}
                                {a.isDefault && <span className="rounded-full bg-ok/10 px-2 py-0.5 text-[10px] font-semibold text-ok">Default</span>}
                              </span>
                              <span className="mt-1 block text-xs leading-relaxed text-muted">
                                {formatAddressLines(a).map((line) => (
                                  <span key={line} className="block">
                                    {line}
                                  </span>
                                ))}
                                <span className="block">Phone: +91 {a.phone}</span>
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>

                    {!showNewForm && (
                      <button type="button" onClick={() => { setShowNewForm(true); setAddrError(''); }} className="btn-outline btn-sm mt-3">
                        + Deliver to a new address
                      </button>
                    )}
                  </div>
                )}

                {showForm && (
                  <div className={clsx('mt-6', savedAddresses.length > 0 && 'rounded-2xl border border-line bg-raised/40 p-4 sm:p-5')}>
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <h3 className="font-display text-base font-bold text-ink">New delivery address</h3>
                      {savedAddresses.length > 0 && (
                        <button type="button" onClick={() => { setShowNewForm(false); setAddrError(''); }} className="text-xs font-semibold text-maroon underline-offset-4 hover:underline">
                          Cancel
                        </button>
                      )}
                    </div>
                    <AddressForm
                      initial={{ fullName: user?.name ?? '', phone: '' }}
                      onSubmit={submitNewAddress}
                      submitLabel={user && saveToAccount ? 'Save address & continue' : 'Use this address'}
                      busy={savingAddr}
                      serverError={addrError}
                      showDefault={Boolean(user)}
                    />
                    {user && (
                      <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-sm text-ink">
                        <input
                          type="checkbox"
                          checked={saveToAccount}
                          onChange={(e) => setSaveToAccount(e.target.checked)}
                          className="h-4 w-4 rounded border-line accent-[#7B1835]"
                        />
                        Save this address to my account for next time
                      </label>
                    )}
                  </div>
                )}

                <div className="mt-6 flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <button type="button" onClick={() => setStep(1)} className="btn-ghost btn-sm text-maroon">
                    <ArrowLeftIcon className="h-4 w-4" /> Back to review
                  </button>
                  {!showForm && (
                    <button type="button" className="btn-primary" onClick={continueFromSaved}>
                      Continue to delivery
                    </button>
                  )}
                </div>
              </section>
            )}

            {/* ------------------------------ Step 3: Delivery ---------------------------- */}
            {step === 3 && checkout.address && (
              <section className="card p-5 sm:p-6" aria-labelledby="step-delivery">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 id="step-delivery" className="font-display text-xl font-bold text-ink">
                      Delivery method
                    </h2>
                    <p className="mt-1 text-sm text-muted">Choose how quickly you&apos;d like your order delivered.</p>
                  </div>
                  <button type="button" onClick={() => setStep(2)} className="text-xs font-semibold text-maroon underline-offset-4 hover:underline">
                    Change address
                  </button>
                </div>

                <div className="mt-4 flex items-start gap-3 rounded-2xl border border-line bg-raised/50 p-4 text-sm">
                  <MapPinIcon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-saffron" />
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">
                      {checkout.address.fullName}
                      {checkout.address.label ? <span className="ml-2 rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted">{checkout.address.label}</span> : null}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      {formatAddressLines(checkout.address).join(', ')} · +91 {checkout.address.phone}
                    </p>
                  </div>
                </div>

                <div className="mt-5 grid gap-3" role="radiogroup" aria-label="Shipping method">
                  {(
                    [
                      {
                        id: 'standard' as const,
                        title: 'Standard Delivery',
                        eta: '3–5 business days',
                        price: standardFree ? 'FREE' : formatINR(4900),
                        note: standardFree ? 'Free on this order (₹999+ after discount)' : 'Free on orders of ₹999+ after discount',
                      },
                      {
                        id: 'express' as const,
                        title: 'Express Delivery',
                        eta: '1–2 business days',
                        price: formatINR(14900),
                        note: 'Priority handling and faster transit to metro PIN codes',
                      },
                    ]
                  ).map((m) => {
                    const active = checkout.method === m.id;
                    return (
                      <label
                        key={m.id}
                        className={clsx(
                          'flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors',
                          active ? 'border-maroon bg-maroon/[0.03] ring-1 ring-maroon/15' : 'border-line bg-surface hover:border-maroon/30',
                        )}
                      >
                        <input
                          type="radio"
                          name="shipping-method"
                          className="sr-only"
                          checked={active}
                          onChange={() => {
                            checkout.set({ method: m.id });
                            setPayError(null);
                          }}
                        />
                        <span
                          className={clsx(
                            'mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border',
                            active ? 'border-maroon bg-maroon' : 'border-line bg-surface',
                          )}
                          aria-hidden="true"
                        >
                          {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                        </span>
                        <span className="flex min-w-0 flex-1 items-start justify-between gap-3">
                          <span>
                            <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                              <TruckIcon className="h-4 w-4 text-maroon" /> {m.title}
                            </span>
                            <span className="mt-1 block text-xs text-muted">{m.eta}</span>
                            <span className="mt-1 block text-[11px] text-muted/90">{m.note}</span>
                          </span>
                          <span className={clsx('shrink-0 text-sm font-bold tabular-nums', m.price === 'FREE' ? 'text-ok' : 'text-ink')}>{m.price}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                <p className="mt-3 text-xs text-muted">Delivery estimates start once your order is confirmed. Remote PIN codes may take a day longer.</p>

                <div className="mt-6 flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <button type="button" onClick={() => setStep(2)} className="btn-ghost btn-sm text-maroon">
                    <ArrowLeftIcon className="h-4 w-4" /> Back to address
                  </button>
                  <button type="button" className="btn-primary" onClick={() => setStep(4)} disabled={pricedQuery.isFetching || hasBlockingIssues}>
                    Continue to payment
                  </button>
                </div>
              </section>
            )}

            {/* ------------------------------ Step 4: Payment ----------------------------- */}
            {step === 4 && checkout.address && (
              <form onSubmit={submitPayment} className="card p-5 sm:p-6" aria-labelledby="step-payment" noValidate>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 id="step-payment" className="font-display text-xl font-bold text-ink">
                      Payment method
                    </h2>
                    <p className="mt-1 text-sm text-muted">All transactions are in Indian Rupees (INR).</p>
                  </div>
                  <button type="button" onClick={() => setStep(3)} className="text-xs font-semibold text-maroon underline-offset-4 hover:underline">
                    Change delivery
                  </button>
                </div>

                {payError && (
                  <div className="mt-4 rounded-2xl border border-danger/25 bg-danger/[0.05] p-4 text-sm text-danger" role="alert">
                    <p className="flex items-start gap-2 font-medium">
                      <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" /> {payError.message}
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-3 text-xs font-semibold">
                      {payError.code === 'BAD_COUPON' && (
                        <button type="button" onClick={() => { removeCoupon(); setPayError(null); }} className="underline underline-offset-2">
                          Remove coupon
                        </button>
                      )}
                      {(payError.code === 'OUT_OF_STOCK' || payError.code === 'CART_CHANGED' || payError.code === 'EMPTY_CART') && (
                        <Link to="/cart" className="underline underline-offset-2">
                          Review cart
                        </Link>
                      )}
                    </div>
                  </div>
                )}

                <div className="mt-5 space-y-3">
                  {(
                    [
                      {
                        id: 'upi' as const,
                        title: 'UPI',
                        desc: 'Google Pay, PhonePe, Paytm or any UPI app',
                        badge: 'Demo payment',
                        icon: <SmartphoneIcon className="h-[18px] w-[18px]" />,
                      },
                      {
                        id: 'card' as const,
                        title: 'Credit / Debit Card',
                        desc: 'Visa, Mastercard, RuPay',
                        badge: 'Demo payment',
                        icon: <CreditCardIcon className="h-[18px] w-[18px]" />,
                      },
                      {
                        id: 'cod' as const,
                        title: 'Cash on Delivery',
                        desc: 'Pay in cash when your order arrives',
                        badge: 'Pay on delivery',
                        icon: <BanknoteIcon className="h-[18px] w-[18px]" />,
                      },
                      ...(stripeEnabled
                        ? [
                            {
                              id: 'stripe' as const,
                              title: 'Stripe Checkout',
                              desc: 'Pay by card or UPI on Stripe’s secure page',
                              badge: 'Stripe test mode',
                              icon: <ShieldIcon className="h-[18px] w-[18px]" />,
                            },
                          ]
                        : []),
                    ] as { id: 'upi' | 'card' | 'cod' | 'stripe'; title: string; desc: string; badge: string; icon: React.ReactNode }[]
                  ).map((m) => {
                    const active = payMethod === m.id;
                    return (
                      <div key={m.id}>
                        <label
                          className={clsx(
                            'flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors',
                            active ? 'border-maroon bg-maroon/[0.03] ring-1 ring-maroon/15' : 'border-line bg-surface hover:border-maroon/30',
                          )}
                        >
                          <input
                            type="radio"
                            name="payment-method"
                            className="sr-only"
                            checked={active}
                            onChange={() => {
                              setPayMethod(m.id);
                              setPayFieldError('');
                              setPayError(null);
                            }}
                          />
                          <span
                            className={clsx(
                              'mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border',
                              active ? 'border-maroon bg-maroon' : 'border-line bg-surface',
                            )}
                            aria-hidden="true"
                          >
                            {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                          </span>
                          <span className="flex min-w-0 flex-1 items-start gap-3">
                            <span className="mt-0.5 hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-raised text-maroon sm:flex">{m.icon}</span>
                            <span className="min-w-0">
                              <span className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-ink">{m.title}</span>
                                <span className={clsx('badge', m.id === 'stripe' ? 'bg-bg text-forest' : m.id === 'cod' ? 'bg-raised text-ink/70' : 'bg-saffron/10 text-[#a84817]')}>
                                  {m.badge}
                                </span>
                              </span>
                              <span className="mt-0.5 block text-xs text-muted">{m.desc}</span>
                            </span>
                          </span>
                        </label>

                        {active && m.id === 'upi' && (
                          <div className="mx-4 mt-3 rounded-xl border border-line bg-raised/50 p-4 sm:ml-10">
                            <label htmlFor="upi-id" className="label">
                              UPI ID
                            </label>
                            <input
                              id="upi-id"
                              className="input sm:max-w-xs"
                              value={upiId}
                              onChange={(e) => { setUpiId(e.target.value); if (payFieldError) setPayFieldError(''); }}
                              placeholder="yourname@bank"
                              autoComplete="off"
                              aria-invalid={payFieldError ? true : undefined}
                            />
                            <p className="mt-2 text-xs leading-relaxed text-muted">
                              This is a <span className="font-semibold text-ink/80">demo payment</span> — no UPI collect request is sent and no money moves. Your order will be marked as paid (demo) for testing.
                            </p>
                          </div>
                        )}
                        {active && m.id === 'card' && (
                          <div className="mx-4 mt-3 rounded-xl border border-line bg-raised/50 p-4 sm:ml-10">
                            <label htmlFor="card-last4" className="label">
                              Last 4 digits of demo card
                            </label>
                            <input
                              id="card-last4"
                              className="input sm:max-w-[160px]"
                              inputMode="numeric"
                              maxLength={4}
                              value={cardLast4}
                              onChange={(e) => { setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4)); if (payFieldError) setPayFieldError(''); }}
                              placeholder="4242"
                              autoComplete="off"
                              aria-invalid={payFieldError ? true : undefined}
                            />
                            <p className="mt-2 text-xs leading-relaxed text-muted">
                              This is a <span className="font-semibold text-ink/80">demo card payment</span> — never enter a real card number or CVV. Only the last 4 digits are stored as a reference and no money moves.
                            </p>
                          </div>
                        )}
                        {active && m.id === 'cod' && (
                          <div className="mx-4 mt-3 rounded-xl border border-line bg-raised/50 p-4 text-xs leading-relaxed text-muted sm:ml-10">
                            Pay <span className="font-semibold text-ink">{priced ? formatINR(priced.total) : 'the order total'}</span> in cash or by UPI to the delivery partner when your order arrives. Please keep exact change ready.
                          </div>
                        )}
                        {active && m.id === 'stripe' && (
                          <div className="mx-4 mt-3 rounded-xl border border-line bg-raised/50 p-4 text-xs leading-relaxed text-muted sm:ml-10">
                            You&apos;ll be redirected to Stripe&apos;s hosted checkout in <span className="font-semibold text-ink/80">test mode</span>. Use Stripe&apos;s test card details on their page — no real money is charged. Your order is confirmed once Stripe notifies us of the payment.
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {payFieldError && (
                  <p className="mt-3 text-xs font-medium text-danger" role="alert">
                    {payFieldError}
                  </p>
                )}

                <div className="mt-6 rounded-2xl border border-line bg-raised/50 p-4">
                  <h3 className="text-[13px] font-semibold text-ink/80">Delivering to</h3>
                  <p className="mt-1 text-sm font-medium text-ink">{checkout.address.fullName}</p>
                  <p className="text-xs leading-relaxed text-muted">
                    {formatAddressLines(checkout.address).join(', ')} · +91 {checkout.address.phone}
                  </p>
                  <div className="mt-3 flex items-center justify-between gap-3 border-t border-line/70 pt-3 text-sm">
                    <span className="text-muted">
                      {checkout.method === 'express' ? 'Express Delivery' : 'Standard Delivery'}
                    </span>
                    <span className="font-medium text-ink">{priced ? (priced.shipping === 0 ? 'FREE' : formatINR(priced.shipping)) : '—'}</span>
                  </div>
                </div>

                <div className="mt-6 flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <button type="button" onClick={() => setStep(3)} className="btn-ghost btn-sm text-maroon" disabled={busy}>
                    <ArrowLeftIcon className="h-4 w-4" /> Back to delivery
                  </button>
                  <button
                    type="submit"
                    className="btn-primary btn-lg"
                    disabled={busy || !priced || hasBlockingIssues || pricedQuery.isFetching}
                  >
                    {busy ? <Spinner className="h-4 w-4" /> : <LockIcon className="h-4 w-4" />}
                    {payMethod === 'stripe'
                      ? `Continue to Stripe · ${priced ? formatINR(priced.total) : ''}`
                      : payMethod === 'cod'
                        ? `Place order · ${priced ? formatINR(priced.total) : ''}`
                        : `Pay (demo) & place order · ${priced ? formatINR(priced.total) : ''}`}
                  </button>
                </div>
                <p className="mt-3 text-center text-[11px] leading-relaxed text-muted sm:text-right">
                  By placing this order you agree to ShopZone&apos;s demo terms. {payMethod === 'cod' ? 'Payment is collected on delivery.' : payMethod === 'stripe' ? 'Payment is processed by Stripe in test mode.' : 'Demo payments do not move real money.'}
                </p>
              </form>
            )}
          </div>

          {/* Sidebar */}
          <aside className="space-y-4 lg:sticky lg:top-6" aria-label="Order summary">
            {summary}
            {pricedQuery.isFetching && priced && (
              <p className="flex items-center gap-2 text-xs text-muted" role="status">
                <Spinner className="h-3.5 w-3.5 text-maroon" /> Updating totals…
              </p>
            )}
            <div className="flex items-center justify-center gap-2 text-[11px] text-muted">
              <ShieldIcon className="h-4 w-4 text-maroon" /> Server-verified prices, coupons &amp; stock
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}

/* ------------------------------ Confirmation ------------------------------ */

function OrderConfirmation({ order, signedIn }: { order: Order; signedIn: boolean }) {
  const paid = order.paymentStatus === 'paid';
  const isCod = order.paymentMethod === 'cod';
  const heading = isCod ? 'Your order is placed' : order.paymentGateway === 'demo' ? 'Payment received — order confirmed' : 'Your order is confirmed';
  return (
    <>
      <Seo title={`Order ${order.orderNumber} confirmed | ShopZone`} description="Thank you for shopping with ShopZone." />
      <div className="border-b border-line bg-raised/70">
        <div className="container-x py-8 sm:py-10">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-ok/12 text-ok" aria-hidden="true">
              <CheckIcon className="h-7 w-7" />
            </span>
            <div>
              <p className="eyebrow mb-1.5">Order confirmed</p>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{heading}</h1>
              <p className="mt-1.5 text-sm text-muted">
                Order <span className="font-semibold text-ink">{order.orderNumber}</span> · placed on {formatDate(order.createdAt)} · confirmation recorded for {order.email}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="container-x py-8">
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_390px]">
          <div className="space-y-5">
            {/* Payment + delivery status */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-line bg-surface p-5">
                <h2 className="font-display text-base font-bold text-ink">Payment</h2>
                <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <span className={clsx('badge', paid ? 'bg-ok/10 text-ok' : 'bg-gold/15 text-[#8a6100]')}>{statusLabel[order.paymentStatus] ?? order.paymentStatus}</span>
                  <span className="text-muted">{paymentMethodLabel(order)}</span>
                </p>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  {isCod
                    ? `Pay ${formatINR(order.total)} in cash when your order arrives.`
                    : order.paymentGateway === 'demo'
                      ? 'Demo payment — no real money moved. This order is marked paid for testing.'
                      : 'Payment processed securely. Your order will be prepared shortly.'}
                </p>
              </div>
              <div className="rounded-2xl border border-line bg-surface p-5">
                <h2 className="font-display text-base font-bold text-ink">Delivery</h2>
                <p className="mt-2 text-sm font-medium text-ink">
                  {order.expectedDeliveryDate ? `Expected by ${formatDate(order.expectedDeliveryDate)}` : 'Delivery date will be confirmed shortly'}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {order.shippingMethod === 'express' ? 'Express Delivery · 1–2 business days' : 'Standard Delivery · 3–5 business days'}
                </p>
                <div className="mt-3 rounded-xl bg-raised/70 p-3 text-xs leading-relaxed text-muted">
                  <p className="font-semibold text-ink">{order.shippingAddress.fullName}</p>
                  <p>{formatAddressLines(order.shippingAddress).join(', ')}</p>
                  <p>Phone: +91 {order.shippingAddress.phone}</p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <h2 className="font-display text-base font-bold text-ink">Items in this order</h2>
              <div className="mt-4">
                <OrderItemsList items={order.items} />
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              {signedIn && (
                <Link to={`/orders/${order._id}`} className="btn-primary">
                  Track this order
                </Link>
              )}
              <Link to="/shop" className="btn-outline">
                Continue shopping
              </Link>
              {!signedIn && (
                <Link to="/register" className="btn-ghost text-maroon">
                  Create an account to track orders
                </Link>
              )}
            </div>
            {!signedIn && (
              <p className="text-xs leading-relaxed text-muted">
                You checked out as a guest. Keep your order number <span className="font-semibold text-ink">{order.orderNumber}</span> handy for any support queries.
              </p>
            )}
          </div>

          <aside className="space-y-4 lg:sticky lg:top-6">
            <AmountSummary
              title="Order summary"
              subtotal={order.subtotal}
              discount={order.discount}
              shipping={order.shipping}
              total={order.total}
              gstBreakdown={order.gstBreakdown}
              couponCode={order.couponCode}
              shippingMethod={order.shippingMethod}
            />
            {order.paymentGateway === 'demo' && (
              <p className="rounded-2xl border border-dashed border-line bg-surface px-4 py-3 text-center text-[11px] leading-relaxed text-muted">
                {gatewayBadge(order)} · No real payment was processed for this order.
              </p>
            )}
            <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-surface p-4 text-xs leading-relaxed text-muted">
              <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0 text-maroon" />
              <span>
                Need help? Visit our <Link to="/info/returns" className="link">returns &amp; refunds</Link> page or contact support with your order number.
              </span>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
