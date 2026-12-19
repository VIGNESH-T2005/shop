import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AmountSummary } from '../components/AmountSummary';
import {
  AlertIcon,
  ArrowLeftIcon,
  BanknoteIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  CreditCardIcon,
  MapPinIcon,
  PackageIcon,
  PrinterIcon,
  ShieldIcon,
  TruckIcon,
} from '../components/Icons';
import { OrderItemsList } from '../components/OrderItemsList';
import { Seo } from '../components/Seo';
import { Skeleton } from '../components/Skeleton';
import { EmptyState, ErrorState, Spinner } from '../components/StateViews';
import { ApiError, api } from '../lib/api';
import { formatDate, formatDateTime, formatINR, gatewayBadge, orderStatusTone, paymentMethodLabel, statusLabel } from '../lib/format';
import { toast } from '../store/ui';
import type { Order } from '../types';

const TRACK_STEPS: { id: string; label: string; hint: string }[] = [
  { id: 'confirmed', label: 'Confirmed', hint: 'Order confirmed' },
  { id: 'processing', label: 'Processing', hint: 'Packing your items' },
  { id: 'shipped', label: 'Shipped', hint: 'Handed to the delivery partner' },
  { id: 'out_for_delivery', label: 'Out for delivery', hint: 'Arriving today' },
  { id: 'delivered', label: 'Delivered', hint: 'Order delivered' },
];
const CANCELLABLE = ['pending', 'confirmed', 'processing'];

function formatAddress(a: Order['shippingAddress']) {
  return [a.line1, a.line2, `${a.city}, ${a.state} ${a.postalCode}`].filter(Boolean);
}

export default function OrderDetail() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [cancelError, setCancelError] = useState('');

  const q = useQuery({
    queryKey: ['order', id],
    queryFn: () => api<Order>(`/orders/${id}`),
    enabled: Boolean(id),
  });

  const cancelMutation = useMutation({
    mutationFn: () => api<Order>(`/orders/${id}/cancel`, { method: 'POST', body: reason.trim() ? { reason: reason.trim() } : {} }),
    onSuccess: (updated) => {
      qc.setQueryData(['order', id], updated);
      void qc.invalidateQueries({ queryKey: ['orders'] });
      setCancelOpen(false);
      setReason('');
      setCancelError('');
      toast.success('Your order has been cancelled.');
    },
    onError: (e) => {
      setCancelError((e as Error).message || 'Could not cancel this order.');
      void qc.invalidateQueries({ queryKey: ['order', id] });
    },
  });

  if (q.isLoading) {
    return (
      <div className="container-x py-8">
        <Skeleton className="h-4 w-52" />
        <Skeleton className="mt-4 h-10 w-72" />
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-4">
            <Skeleton className="h-44 w-full rounded-2xl" />
            <Skeleton className="h-56 w-full rounded-2xl" />
          </div>
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (q.isError || !q.data) {
    const notFound = q.error instanceof ApiError && (q.error.status === 404 || q.error.status === 403);
    return (
      <div className="container-x py-8">
        {notFound ? (
          <EmptyState
            icon={<PackageIcon className="h-8 w-8" />}
            title="Order not found"
            message="We couldn't find this order in your account. It may belong to a different account or the link may be incorrect."
            action={
              <Link to="/orders" className="btn-primary">
                Back to my orders
              </Link>
            }
          />
        ) : (
          <ErrorState title="Could not load this order" message={(q.error as Error)?.message} onRetry={() => void q.refetch()} />
        )}
      </div>
    );
  }

  const order = q.data;
  const cancelled = order.fulfillmentStatus === 'cancelled';
  const currentStepIndex = TRACK_STEPS.findIndex((s) => s.id === order.fulfillmentStatus);
  const isPendingStripe = order.fulfillmentStatus === 'pending' && order.paymentStatus === 'pending';
  const canCancel = CANCELLABLE.includes(order.fulfillmentStatus) && !isPendingStripe;
  const paymentPending = order.paymentStatus === 'pending';
  const isCod = order.paymentMethod === 'cod';

  return (
    <>
      <Seo title={`Order ${order.orderNumber} | ShopZone`} description={`View details and tracking for ShopZone order ${order.orderNumber}.`} />

      <div className="print-sheet">
        <div className="border-b border-line bg-raised/70">
          <div className="container-x py-6 sm:py-8">
            <nav aria-label="Breadcrumb" className="no-print mb-3 flex flex-wrap items-center gap-1.5 text-xs text-muted">
              <Link to="/" className="hover:text-maroon">
                Home
              </Link>
              <ChevronRightIcon className="h-3.5 w-3.5" />
              <Link to="/orders" className="hover:text-maroon">
                My orders
              </Link>
              <ChevronRightIcon className="h-3.5 w-3.5" />
              <span className="text-ink/80">{order.orderNumber}</span>
            </nav>

            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="eyebrow mb-1.5">Order details</p>
                <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Order {order.orderNumber}</h1>
                <p className="mt-1.5 text-sm text-muted">
                  Placed on {formatDateTime(order.createdAt)} · {order.items.reduce((n, i) => n + i.qty, 0)} item{order.items.reduce((n, i) => n + i.qty, 0) === 1 ? '' : 's'}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className={clsx('badge', orderStatusTone[order.fulfillmentStatus] ?? 'bg-ink/[0.06] text-ink/70')}>
                    {statusLabel[order.fulfillmentStatus] ?? order.fulfillmentStatus}
                  </span>
                  <span className={clsx('badge', orderStatusTone[order.paymentStatus] ?? 'bg-ink/[0.06] text-ink/70')}>
                    {statusLabel[order.paymentStatus] ?? order.paymentStatus}
                  </span>
                  <span className="badge bg-surface text-ink/70 ring-1 ring-line">{gatewayBadge(order)}</span>
                </div>
              </div>

              <div className="no-print flex flex-wrap gap-2.5">
                <button type="button" className="btn-outline btn-sm" onClick={() => window.print()}>
                  <PrinterIcon className="h-4 w-4" /> Print invoice
                </button>
                {canCancel && !cancelOpen && (
                  <button type="button" className="btn-danger btn-sm" onClick={() => setCancelOpen(true)}>
                    Cancel order
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="container-x py-7 sm:py-8">
          {/* Banners */}
          {cancelled && (
            <div className="mb-5 flex items-start gap-3 rounded-2xl border border-danger/25 bg-danger/[0.05] p-4 text-sm text-danger" role="status">
              <AlertIcon className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">This order was cancelled{order.cancelledAt ? ` on ${formatDate(order.cancelledAt)}` : ''}.</p>
                <p className="mt-0.5 text-xs text-danger/85">
                  {order.cancelReason || 'No reason was provided.'}
                  {order.paymentStatus === 'refunded' ? ' Any payment received has been marked as refunded (demo orders show an immediate simulated refund).' : ''}
                </p>
              </div>
            </div>
          )}
          {isPendingStripe && (
            <div className="mb-5 flex items-start gap-3 rounded-2xl border border-gold/30 bg-gold/[0.08] p-4 text-sm text-[#7a5600]" role="status">
              <ClockIcon className="mt-0.5 h-5 w-5 shrink-0" />
              <p>We&apos;re waiting for Stripe to confirm your payment. This order will move to processing as soon as payment is confirmed.</p>
            </div>
          )}
          {order.paymentStatus === 'paid' && order.paymentGateway === 'demo' && !cancelled && (
            <div className="mb-5 flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 text-sm text-muted">
              <ShieldIcon className="mt-0.5 h-5 w-5 shrink-0 text-maroon" />
              <p>
                <span className="font-semibold text-ink">Demo payment:</span> this order was paid using ShopZone&apos;s simulated payment flow. No real money moved.
              </p>
            </div>
          )}
          {isCod && paymentPending && !cancelled && (
            <div className="mb-5 flex items-start gap-3 rounded-2xl border border-saffron/25 bg-saffron/[0.06] p-4 text-sm text-[#8f3d14]">
              <BanknoteIcon className="mt-0.5 h-5 w-5 shrink-0" />
              <p>
                <span className="font-semibold">Cash on Delivery:</span> please pay {formatINR(order.total)} when your order arrives. Payment status changes to paid once delivered.
              </p>
            </div>
          )}

          {/* Cancel confirmation */}
          {cancelOpen && canCancel && (
            <div className="no-print mb-5 rounded-2xl border border-danger/25 bg-surface p-5" role="region" aria-label="Cancel order">
              <h2 className="font-display text-lg font-bold text-ink">Cancel this order?</h2>
              <p className="mt-1 text-sm text-muted">
                {order.paymentStatus === 'paid'
                  ? 'Your payment will be marked as refunded in this demo store. Stock is released back to the catalogue.'
                  : 'No payment has been taken. Any reserved stock will be released.'}
              </p>
              <label htmlFor="cancel-reason" className="label mt-4">
                Reason <span className="font-normal text-muted">(optional)</span>
              </label>
              <textarea
                id="cancel-reason"
                className="input"
                rows={2}
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Ordered the wrong size, found a better option…"
              />
              {cancelError && (
                <p className="mt-2 text-xs font-medium text-danger" role="alert">
                  {cancelError}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2.5">
                <button type="button" className="btn-danger btn-sm" disabled={cancelMutation.isPending} onClick={() => cancelMutation.mutate()}>
                  {cancelMutation.isPending && <Spinner className="h-3.5 w-3.5" />}
                  Yes, cancel my order
                </button>
                <button type="button" className="btn-ghost btn-sm" disabled={cancelMutation.isPending} onClick={() => { setCancelOpen(false); setCancelError(''); }}>
                  Keep my order
                </button>
              </div>
            </div>
          )}

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px]">
            <div className="space-y-6">
              {/* Tracking */}
              {!cancelled && (
                <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6" aria-labelledby="tracking-title">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 id="tracking-title" className="font-display text-lg font-bold text-ink">
                        Order tracking
                      </h2>
                      <p className="mt-0.5 text-xs text-muted">
                        {order.expectedDeliveryDate
                          ? order.fulfillmentStatus === 'delivered'
                            ? `Delivered${order.deliveredAt ? ` on ${formatDate(order.deliveredAt)}` : ''}`
                            : `Expected delivery by ${formatDate(order.expectedDeliveryDate)}`
                          : 'Delivery estimate available once confirmed'}
                      </p>
                    </div>
                    {order.shippingMethod === 'express' ? (
                      <span className="badge bg-maroon/10 text-maroon">Express delivery</span>
                    ) : (
                      <span className="badge bg-raised text-ink/70">Standard delivery</span>
                    )}
                  </div>

                  {/* Stepper */}
                  <ol className="mt-6 grid grid-cols-5 gap-1.5 sm:gap-3" aria-label="Fulfilment progress">
                    {TRACK_STEPS.map((s, idx) => {
                      const done = !isPendingStripe && idx <= currentStepIndex;
                      const current = !isPendingStripe && idx === currentStepIndex;
                      if (isPendingStripe && idx === 0) {
                        // Awaiting payment: no step completed yet
                      }
                      return (
                        <li key={s.id} className="flex min-w-0 flex-col items-center text-center">
                          <div className="flex w-full items-center">
                            <span className={clsx('h-0.5 flex-1', idx === 0 ? 'bg-transparent' : done ? 'bg-maroon/40' : 'bg-line')} aria-hidden="true" />
                            <span
                              className={clsx(
                                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-bold transition-colors',
                                done ? 'border-maroon bg-maroon text-white' : 'border-line bg-surface text-muted',
                                current && 'ring-4 ring-maroon/10',
                              )}
                              aria-current={current ? 'step' : undefined}
                            >
                              {done && !current ? <CheckIcon className="h-4 w-4" /> : idx + 1}
                            </span>
                            <span className={clsx('h-0.5 flex-1', idx === TRACK_STEPS.length - 1 ? 'bg-transparent' : idx < currentStepIndex && !isPendingStripe ? 'bg-maroon/40' : 'bg-line')} aria-hidden="true" />
                          </div>
                          <span className={clsx('mt-2 text-[11px] font-semibold leading-tight sm:text-xs', done ? 'text-ink' : 'text-muted')}>{s.label}</span>
                          <span className="mt-0.5 hidden text-[11px] leading-snug text-muted md:block">{s.hint}</span>
                        </li>
                      );
                    })}
                  </ol>

                  {(order.trackingNumber || order.trackingCarrier) && (
                    <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-raised/70 px-4 py-3 text-sm">
                      {order.trackingCarrier && (
                        <p>
                          <span className="text-muted">Carrier:</span> <span className="font-semibold text-ink">{order.trackingCarrier}</span>
                        </p>
                      )}
                      {order.trackingNumber && (
                        <p>
                          <span className="text-muted">Tracking no:</span> <span className="font-mono text-[13px] font-semibold text-ink">{order.trackingNumber}</span>
                        </p>
                      )}
                    </div>
                  )}
                  {(order.simulatedTracking || order.fulfillmentStatus === 'shipped' || order.fulfillmentStatus === 'out_for_delivery') && order.simulatedTracking !== false && (
                    <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted">
                      <TruckIcon className="mt-0.5 h-4 w-4 shrink-0 text-saffron" />
                      Simulated tracking: this demo order isn&apos;t linked to a real courier. Status updates are managed by the store admin and shown here for demonstration.
                    </p>
                  )}
                </section>
              )}

              {/* Items */}
              <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6" aria-labelledby="order-items-title">
                <h2 id="order-items-title" className="font-display text-lg font-bold text-ink">
                  Items ({order.items.length})
                </h2>
                <div className="mt-4">
                  <OrderItemsList items={order.items} />
                </div>
              </section>

              {/* Timeline */}
              <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6" aria-labelledby="timeline-title">
                <h2 id="timeline-title" className="font-display text-lg font-bold text-ink">
                  Order history
                </h2>
                {order.timeline?.length ? (
                  <ol className="mt-4 space-y-0">
                    {[...order.timeline].reverse().map((t, idx, arr) => (
                      <li key={`${t.status}-${t.at}-${idx}`} className="relative flex gap-3.5 pb-5 last:pb-0">
                        {idx < arr.length - 1 && <span className="absolute left-[7px] top-4 h-full w-px bg-line" aria-hidden="true" />}
                        <span
                          className={clsx(
                            'relative z-[1] mt-1 flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-full border-2 bg-surface',
                            t.status === 'cancelled' || t.status === 'failed' ? 'border-danger' : t.status === 'refunded' ? 'border-muted' : 'border-maroon',
                          )}
                          aria-hidden="true"
                        >
                          <span className={clsx('h-1.5 w-1.5 rounded-full', t.status === 'cancelled' || t.status === 'failed' ? 'bg-danger' : t.status === 'refunded' ? 'bg-muted' : 'bg-maroon')} />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink">{statusLabel[t.status] ?? t.status}</p>
                          {t.note && <p className="mt-0.5 text-xs leading-relaxed text-muted">{t.note}</p>}
                          <p className="mt-1 text-[11px] text-muted/80">{formatDateTime(t.at)}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-3 text-sm text-muted">No updates recorded yet.</p>
                )}
              </section>
            </div>

            {/* Sidebar */}
            <aside className="space-y-5">
              <AmountSummary
                title="Payment summary"
                subtotal={order.subtotal}
                discount={order.discount}
                shipping={order.shipping}
                total={order.total}
                gstBreakdown={order.gstBreakdown}
                couponCode={order.couponCode}
                shippingMethod={order.shippingMethod}
              />

              <section className="rounded-2xl border border-line bg-surface p-5" aria-labelledby="payment-details-title">
                <h2 id="payment-details-title" className="font-display text-base font-bold text-ink">
                  Payment details
                </h2>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-muted">Method</dt>
                    <dd className="flex items-center gap-1.5 text-right font-medium text-ink">
                      {order.paymentMethod === 'cod' ? <BanknoteIcon className="h-4 w-4 text-muted" /> : <CreditCardIcon className="h-4 w-4 text-muted" />}
                      {paymentMethodLabel(order)}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-muted">Status</dt>
                    <dd>
                      <span className={clsx('badge', orderStatusTone[order.paymentStatus] ?? 'bg-ink/[0.06] text-ink/70')}>
                        {statusLabel[order.paymentStatus] ?? order.paymentStatus}
                      </span>
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-muted">Processing</dt>
                    <dd className="font-medium text-ink">{gatewayBadge(order)}</dd>
                  </div>
                  {order.paymentReference && (
                    <div className="flex items-start justify-between gap-3">
                      <dt className="shrink-0 text-muted">Reference</dt>
                      <dd className="break-all text-right font-mono text-xs text-ink">{order.paymentReference}</dd>
                    </div>
                  )}
                  {order.paidAt && (
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-muted">Paid on</dt>
                      <dd className="text-right text-ink">{formatDateTime(order.paidAt)}</dd>
                    </div>
                  )}
                  {order.refundedCents > 0 && (
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-muted">Refunded</dt>
                      <dd className="text-right font-medium text-ink">{formatINR(order.refundedCents)}</dd>
                    </div>
                  )}
                </dl>
              </section>

              <section className="rounded-2xl border border-line bg-surface p-5" aria-labelledby="shipping-details-title">
                <h2 id="shipping-details-title" className="flex items-center gap-2 font-display text-base font-bold text-ink">
                  <MapPinIcon className="h-4 w-4 text-saffron" /> Shipping address
                </h2>
                <div className="mt-3 text-sm">
                  <p className="font-semibold text-ink">{order.shippingAddress.fullName}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    {formatAddress(order.shippingAddress).map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))}
                    <span className="block">India</span>
                    <span className="mt-1 block">Phone: +91 {order.shippingAddress.phone}</span>
                    <span className="block">Email: {order.email}</span>
                  </p>
                </div>
              </section>

              <div className="no-print flex flex-wrap gap-2.5">
                <Link to="/orders" className="btn-outline btn-sm flex-1">
                  <ArrowLeftIcon className="h-4 w-4" /> All orders
                </Link>
                <Link to="/shop" className="btn-ghost btn-sm flex-1">
                  Need something else?
                </Link>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </>
  );
}
