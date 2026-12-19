import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AmountSummary } from '../../components/AmountSummary';
import { Drawer } from '../../components/Drawer';
import {
  AlertIcon,
  BanknoteIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  MapPinIcon,
  PackageIcon,
  SearchIcon,
  TruckIcon,
} from '../../components/Icons';
import { OrderItemsList } from '../../components/OrderItemsList';
import { Seo } from '../../components/Seo';
import { Skeleton } from '../../components/Skeleton';
import { EmptyState, ErrorState, Spinner } from '../../components/StateViews';
import { api, apiList, ApiError, qs } from '../../lib/api';
import { formatDate, formatDateTime, formatINR, gatewayBadge, orderStatusTone, paymentMethodLabel, rupeesToPaise, statusLabel } from '../../lib/format';
import { toast } from '../../store/ui';
import type { FulfillmentStatus, Meta, Order } from '../../types';

const PAGE_SIZE = 12;
const FLOW: FulfillmentStatus[] = ['pending', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered'];
const STATUS_OPTIONS: FulfillmentStatus[] = ['pending', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'];
const PAYMENT_OPTIONS = ['pending', 'paid', 'failed', 'refunded', 'partially_refunded'];
const CANCELLABLE: FulfillmentStatus[] = ['pending', 'confirmed', 'processing'];

function errorText(e: unknown) {
  if (e instanceof ApiError && e.details?.length) return e.details.map((d) => d.message).join(' ');
  return (e as Error)?.message || 'Something went wrong.';
}

function customerOf(o: Order) {
  if (o.user && typeof o.user === 'object') return { name: o.user.name, email: o.user.email };
  return { name: 'Guest', email: o.email };
}

function addressLines(a: Order['shippingAddress']) {
  return [a.line1, a.line2, `${a.city}, ${a.state} ${a.postalCode}`].filter(Boolean);
}

/* ------------------------------ Order drawer ------------------------------ */

function FulfilmentPanel({ order }: { order: Order }) {
  const qc = useQueryClient();
  const curIdx = FLOW.indexOf(order.fulfillmentStatus);
  const options = order.fulfillmentStatus === 'cancelled' || curIdx === -1 ? [] : FLOW.slice(curIdx + 1);
  const payable = ['paid', 'partially_refunded'].includes(order.paymentStatus) || (order.paymentMethod === 'cod' && order.paymentStatus === 'pending');
  const canUpdate = payable && options.length > 0;

  const [status, setStatus] = useState<string>(options[0] ?? '');
  const [trackingNumber, setTrackingNumber] = useState(order.trackingNumber ?? '');
  const [carrier, setCarrier] = useState(order.trackingCarrier ?? '');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setStatus(options[0] ?? '');
    setTrackingNumber(order.trackingNumber ?? '');
    setCarrier(order.trackingCarrier ?? '');
    setNote('');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order._id, order.fulfillmentStatus]);

  const update = useMutation({
    mutationFn: () =>
      api<Order>(`/admin/orders/${order._id}`, {
        method: 'PATCH',
        body: {
          fulfillmentStatus: status,
          ...(trackingNumber.trim() ? { trackingNumber: trackingNumber.trim() } : {}),
          ...(carrier.trim() ? { trackingCarrier: carrier.trim() } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        },
      }),
    onSuccess: (updated) => {
      qc.setQueryData(['admin-order', order._id], updated);
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
      void qc.invalidateQueries({ queryKey: ['admin-stats'] });
      setNote('');
      setError('');
      toast.success(`Order moved to ${statusLabel[status] ?? status}.`);
    },
    onError: (e) => setError(errorText(e)),
  });

  if (order.fulfillmentStatus === 'cancelled') return null;

  return (
    <section className="rounded-2xl border border-line bg-surface p-5" aria-labelledby="fulfil-title">
      <h3 id="fulfil-title" className="flex items-center gap-2 font-display text-base font-bold text-ink">
        <TruckIcon className="h-4 w-4 text-maroon" /> Update fulfilment
      </h3>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="font-medium text-ink/75">Current status:</span>
        <span className={clsx('badge', orderStatusTone[order.fulfillmentStatus])}>{statusLabel[order.fulfillmentStatus] ?? order.fulfillmentStatus}</span>
      </div>

      {!canUpdate ? (
        <p className="mt-3 rounded-xl bg-raised/70 px-3.5 py-3 text-xs leading-relaxed text-muted">
          {order.fulfillmentStatus === 'delivered'
            ? 'This order has been delivered. No further fulfilment updates are needed.'
            : !payable
              ? 'This order cannot be fulfilled until payment is confirmed. Stripe orders become eligible once paid; Cash on Delivery orders are ready to fulfil.'
              : 'No further status updates are available.'}
        </p>
      ) : (
        <form
          className="mt-4 space-y-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            setError('');
            update.mutate();
          }}
          noValidate
        >
          <div>
            <label htmlFor="admin-next-status" className="label">
              Move order to
            </label>
            <select id="admin-next-status" className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
              {options.map((s) => (
                <option key={s} value={s}>
                  {statusLabel[s] ?? s}
                  {s === 'delivered' && order.paymentMethod === 'cod' && order.paymentStatus === 'pending' ? ' — collects COD payment' : ''}
                </option>
              ))}
            </select>
            {status === 'delivered' && order.paymentMethod === 'cod' && order.paymentStatus === 'pending' && (
              <p className="mt-1.5 text-[11px] text-muted">Marking a Cash on Delivery order as delivered records the cash as collected and marks it paid.</p>
            )}
          </div>

          {(status === 'shipped' || status === 'out_for_delivery' || status === 'delivered') && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="admin-tracking-number" className="label">
                  Tracking number <span className="font-normal text-muted">(optional)</span>
                </label>
                <input
                  id="admin-tracking-number"
                  className="input"
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="e.g. SZDEMO4F2A9C"
                  maxLength={100}
                />
              </div>
              <div>
                <label htmlFor="admin-carrier" className="label">
                  Carrier <span className="font-normal text-muted">(optional)</span>
                </label>
                <input id="admin-carrier" className="input" value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder="Leave blank for simulated tracking" maxLength={60} />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="admin-note" className="label">
              Internal timeline note <span className="font-normal text-muted">(optional)</span>
            </label>
            <input id="admin-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Visible to the customer on their order timeline" maxLength={300} />
          </div>

          {error && (
            <p className="rounded-xl border border-danger/25 bg-danger/[0.05] px-3.5 py-2.5 text-xs font-medium text-danger" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="btn-primary btn-sm" disabled={update.isPending}>
            {update.isPending && <Spinner className="h-3.5 w-3.5" />}
            Save status update
          </button>
          {!carrier.trim() && status === 'shipped' && (
            <p className="text-[11px] leading-relaxed text-muted">
              Without a carrier name, the order uses simulated tracking: a demo tracking ID is generated automatically and the customer sees a “simulated tracking” note.
            </p>
          )}
        </form>
      )}
    </section>
  );
}

function CancelPanel({ order }: { order: Order }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const canCancel = CANCELLABLE.includes(order.fulfillmentStatus);

  const cancel = useMutation({
    mutationFn: () => api<Order>(`/admin/orders/${order._id}/cancel`, { method: 'POST', body: reason.trim() ? { reason: reason.trim() } : {} }),
    onSuccess: (updated) => {
      qc.setQueryData(['admin-order', order._id], updated);
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
      void qc.invalidateQueries({ queryKey: ['admin-stats'] });
      setOpen(false);
      setReason('');
      setError('');
      toast.success('Order cancelled and stock released.');
    },
    onError: (e) => setError(errorText(e)),
  });

  if (!canCancel) return null;

  return (
    <section className="rounded-2xl border border-danger/20 bg-surface p-5" aria-labelledby="cancel-order-title">
      <h3 id="cancel-order-title" className="font-display text-base font-bold text-ink">
        Cancel order
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Only orders that have not shipped can be cancelled. Reserved stock is released; paid or demo-paid orders are marked refunded automatically.
      </p>
      {!open ? (
        <button type="button" className="btn-danger btn-sm mt-3" onClick={() => setOpen(true)}>
          Cancel this order
        </button>
      ) : (
        <div className="mt-3 space-y-3">
          <div>
            <label htmlFor="admin-cancel-reason" className="label">
              Reason <span className="font-normal text-muted">(optional, shown to the customer)</span>
            </label>
            <input id="admin-cancel-reason" className="input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="e.g. Out of stock, customer request" />
          </div>
          {error && (
            <p className="text-xs font-medium text-danger" role="alert">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-danger btn-sm"
              disabled={cancel.isPending}
              onClick={() => {
                if (window.confirm(`Cancel order ${order.orderNumber}? This cannot be undone.`)) cancel.mutate();
              }}
            >
              {cancel.isPending && <Spinner className="h-3.5 w-3.5" />}
              Confirm cancellation
            </button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => { setOpen(false); setError(''); }} disabled={cancel.isPending}>
              Keep order
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function RefundPanel({ order }: { order: Order }) {
  const qc = useQueryClient();
  const remaining = order.total - (order.refundedCents ?? 0);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const canRefund = ['paid', 'partially_refunded'].includes(order.paymentStatus) && remaining > 0;

  const refund = useMutation({
    mutationFn: (amountPaise?: number) =>
      api<Order>(`/admin/orders/${order._id}/refund`, {
        method: 'POST',
        body: { ...(amountPaise ? { amount: amountPaise } : {}), ...(reason.trim() ? { reason: reason.trim() } : {}) },
      }),
    onSuccess: (updated) => {
      qc.setQueryData(['admin-order', order._id], updated);
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
      void qc.invalidateQueries({ queryKey: ['admin-stats'] });
      setAmount('');
      setReason('');
      setError('');
      toast.success('Refund recorded.');
    },
    onError: (e) => setError(errorText(e)),
  });

  if (!canRefund) return null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    let paise: number | undefined;
    if (amount.trim()) {
      paise = rupeesToPaise(amount);
      if (!Number.isFinite(paise) || paise < 1) {
        setError('Enter a valid refund amount in rupees, or leave it blank for a full refund.');
        return;
      }
      if (paise > remaining) {
        setError(`Refund cannot exceed the remaining ${formatINR(remaining)}.`);
        return;
      }
    }
    const label = paise ? formatINR(paise) : formatINR(remaining);
    if (!window.confirm(`Record a refund of ${label} for ${order.orderNumber}?`)) return;
    refund.mutate(paise);
  };

  const processing = order.paymentGateway === 'stripe' ? 'Stripe test mode' : order.paymentGateway === 'demo' ? 'demo refund (no real money moves)' : 'offline refund (mark only)';

  return (
    <section className="rounded-2xl border border-line bg-surface p-5" aria-labelledby="refund-order-title">
      <h3 id="refund-order-title" className="font-display text-base font-bold text-ink">
        Issue refund
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Remaining refundable amount: <span className="font-semibold text-ink">{formatINR(remaining)}</span>
        {order.refundedCents > 0 ? ` (already refunded ${formatINR(order.refundedCents)})` : ''}. Processing:{' '}
        <span className="font-medium text-ink/80">{processing}</span>.
      </p>
      <form onSubmit={submit} className="mt-3 space-y-3" noValidate>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="admin-refund-amount" className="label">
              Amount in ₹ <span className="font-normal text-muted">(blank = full remaining)</span>
            </label>
            <input
              id="admin-refund-amount"
              className="input"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={String(remaining / 100)}
            />
          </div>
          <div>
            <label htmlFor="admin-refund-reason" className="label">
              Reason <span className="font-normal text-muted">(optional)</span>
            </label>
            <input id="admin-refund-reason" className="input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="e.g. Damaged in transit" />
          </div>
        </div>
        {error && (
          <p className="text-xs font-medium text-danger" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn-outline btn-sm" disabled={refund.isPending}>
          {refund.isPending && <Spinner className="h-3.5 w-3.5" />}
          {amount.trim() ? 'Record partial refund' : 'Record full refund'}
        </button>
        <p className="text-[11px] leading-relaxed text-muted">A full refund on an unshipped order also cancels it and returns the stock to the catalogue.</p>
      </form>
    </section>
  );
}

function OrderDrawer({ orderId, fallback, onClose }: { orderId: string; fallback?: Order; onClose: () => void }) {
  const q = useQuery({
    queryKey: ['admin-order', orderId],
    queryFn: () => api<Order>(`/orders/${orderId}`),
    placeholderData: fallback,
    enabled: Boolean(orderId),
  });
  const order = q.data ?? fallback;

  return (
    <Drawer
      open={Boolean(orderId)}
      onClose={onClose}
      title={order ? `Order ${order.orderNumber}` : 'Loading order…'}
      subtitle={order ? `Placed ${formatDateTime(order.createdAt)} · ${paymentMethodLabel(order)}` : undefined}
      width="max-w-3xl"
    >
      {!order ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-48 w-full rounded-2xl" />
        </div>
      ) : q.isError && !fallback ? (
        <ErrorState title="Could not load this order" message={(q.error as Error)?.message} onRetry={() => void q.refetch()} />
      ) : (
        <div className="space-y-5">
          {/* Summary strip */}
          <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Customer</p>
                <p className="mt-0.5 text-sm font-semibold text-ink">{customerOf(order).name}</p>
                <p className="text-xs text-muted">{order.email}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={clsx('badge', orderStatusTone[order.fulfillmentStatus] ?? 'bg-ink/[0.06] text-ink/70')}>{statusLabel[order.fulfillmentStatus] ?? order.fulfillmentStatus}</span>
                <span className={clsx('badge', orderStatusTone[order.paymentStatus] ?? 'bg-ink/[0.06] text-ink/70')}>{statusLabel[order.paymentStatus] ?? order.paymentStatus}</span>
                <span className="badge bg-raised text-ink/70">{gatewayBadge(order)}</span>
              </div>
            </div>
            {order.paymentReference && (
              <p className="mt-3 text-[11px] text-muted">
                Payment reference: <span className="font-mono text-ink/80">{order.paymentReference}</span>
              </p>
            )}
            {order.cancelReason && order.fulfillmentStatus === 'cancelled' && (
              <p className="mt-3 flex items-start gap-2 rounded-xl bg-danger/[0.05] px-3 py-2.5 text-xs text-danger">
                <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Cancelled: {order.cancelReason}
              </p>
            )}
          </div>

          <div className="grid items-start gap-5 md:grid-cols-2">
            {/* Items + summary */}
            <div className="space-y-5">
              <section className="rounded-2xl border border-line bg-surface p-5">
                <h3 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                  <PackageIcon className="h-4 w-4 text-saffron" /> Items ({order.items.reduce((n, i) => n + i.qty, 0)})
                </h3>
                <div className="mt-3">
                  <OrderItemsList items={order.items} />
                </div>
              </section>
              <AmountSummary
                subtotal={order.subtotal}
                discount={order.discount}
                shipping={order.shipping}
                total={order.total}
                gstBreakdown={order.gstBreakdown}
                couponCode={order.couponCode}
                shippingMethod={order.shippingMethod}
              />
            </div>

            {/* Address + timeline */}
            <div className="space-y-5">
              <section className="rounded-2xl border border-line bg-surface p-5">
                <h3 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                  <MapPinIcon className="h-4 w-4 text-saffron" /> Shipping address
                </h3>
                <div className="mt-2.5 text-sm">
                  <p className="font-semibold text-ink">{order.shippingAddress.fullName}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    {addressLines(order.shippingAddress).map((l) => (
                      <span key={l} className="block">
                        {l}
                      </span>
                    ))}
                    <span className="block">India · +91 {order.shippingAddress.phone}</span>
                  </p>
                  <p className="mt-2 text-[11px] text-muted">
                    {order.shippingMethod === 'express' ? 'Express delivery (1–2 business days)' : 'Standard delivery (3–5 business days)'}
                    {order.expectedDeliveryDate ? ` · ETA ${formatDate(order.expectedDeliveryDate)}` : ''}
                  </p>
                  {(order.trackingNumber || order.trackingCarrier) && (
                    <div className="mt-3 rounded-xl bg-raised/70 px-3 py-2.5 text-xs">
                      {order.trackingCarrier && (
                        <p>
                          <span className="text-muted">Carrier:</span> <span className="font-semibold text-ink">{order.trackingCarrier}</span>
                        </p>
                      )}
                      {order.trackingNumber && (
                        <p className={order.trackingCarrier ? 'mt-0.5' : ''}>
                          <span className="text-muted">Tracking:</span> <span className="font-mono font-semibold text-ink">{order.trackingNumber}</span>
                        </p>
                      )}
                      {order.simulatedTracking !== false && <p className="mt-1 text-[11px] text-muted">Simulated tracking — no real courier is linked.</p>}
                    </div>
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-line bg-surface p-5">
                <h3 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                  <ClockIcon className="h-4 w-4 text-saffron" /> Timeline
                </h3>
                {order.timeline?.length ? (
                  <ol className="mt-3 space-y-3.5">
                    {[...order.timeline].reverse().map((t, idx) => (
                      <li key={`${t.status}-${t.at}-${idx}`} className="flex gap-3">
                        <span
                          className={clsx(
                            'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                            t.status === 'cancelled' || t.status === 'failed' ? 'bg-danger' : t.status === 'refunded' ? 'bg-muted' : 'bg-maroon',
                          )}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-ink">{statusLabel[t.status] ?? t.status}</p>
                          {t.note && <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{t.note}</p>}
                          <p className="mt-0.5 text-[10.5px] text-muted/80">{formatDateTime(t.at)}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-2 text-xs text-muted">No timeline entries yet.</p>
                )}
              </section>
            </div>
          </div>

          <FulfilmentPanel order={order} />
          <div className="grid items-start gap-5 md:grid-cols-2">
            <CancelPanel order={order} />
            <RefundPanel order={order} />
          </div>

          {order.paymentMethod === 'cod' && order.paymentStatus === 'pending' && order.fulfillmentStatus !== 'cancelled' && (
            <p className="flex items-start gap-2 rounded-2xl border border-saffron/25 bg-saffron/[0.06] px-4 py-3 text-xs leading-relaxed text-[#8f3d14]">
              <BanknoteIcon className="mt-0.5 h-4 w-4 shrink-0" /> Cash on Delivery order — payment is collected on delivery and auto-marked paid when you set the status to Delivered.
            </p>
          )}
        </div>
      )}
    </Drawer>
  );
}

/* ---------------------------------- Page ---------------------------------- */

export default function AdminOrders() {
  const [sp, setSp] = useSearchParams();
  const page = Math.max(1, Number(sp.get('page')) || 1);
  const status = sp.get('status') ?? '';
  const paymentStatus = sp.get('paymentStatus') ?? '';
  const q = sp.get('q') ?? '';
  const openId = sp.get('order') ?? '';
  const [search, setSearch] = useState(q);

  useEffect(() => setSearch(q), [q]);

  const update = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === '') next.delete(k);
      else next.set(k, v);
    }
    if (!('page' in patch)) next.delete('page');
    setSp(next, { replace: true });
  };

  const params = { page, limit: PAGE_SIZE, status: status || undefined, paymentStatus: paymentStatus || undefined, q: q || undefined };
  const list = useQuery({
    queryKey: ['admin-orders', params],
    queryFn: () => apiList<Order>(`/admin/orders${qs(params)}`),
    placeholderData: (prev) => prev,
  });
  const orders = list.data?.items ?? [];
  const meta: Meta = list.data?.meta ?? { page, limit: PAGE_SIZE, total: 0, pages: 1 };
  const fallback = orders.find((o) => o._id === openId);
  const hasFilters = Boolean(status || paymentStatus || q);

  const submitSearch = (e: FormEvent) => {
    e.preventDefault();
    update({ q: search.trim() || undefined });
  };

  return (
    <div className="space-y-5">
      <Seo title="Admin Orders | ShopZone" description="Manage ShopZone orders." />

      {/* Filters */}
      <div className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <form onSubmit={submitSearch} className="relative min-w-[200px] flex-1 sm:max-w-xs" role="search">
            <label htmlFor="admin-order-search" className="sr-only">
              Search orders
            </label>
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="admin-order-search"
              type="search"
              className="input py-2 pl-9 text-[13px]"
              placeholder="Order number or email"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </form>
          <div>
            <label htmlFor="filter-order-status" className="label !mb-1 text-[11px]">
              Fulfilment
            </label>
            <select id="filter-order-status" className="input w-auto py-2 text-[13px]" value={status} onChange={(e) => update({ status: e.target.value || undefined })}>
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {statusLabel[s]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="filter-payment-status" className="label !mb-1 text-[11px]">
              Payment
            </label>
            <select
              id="filter-payment-status"
              className="input w-auto py-2 text-[13px]"
              value={paymentStatus}
              onChange={(e) => update({ paymentStatus: e.target.value || undefined })}
            >
              <option value="">All payments</option>
              {PAYMENT_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {statusLabel[s] ?? s}
                </option>
              ))}
            </select>
          </div>
          {hasFilters && (
            <button type="button" className="btn-ghost btn-sm text-maroon" onClick={() => setSp({}, { replace: true })}>
              Clear filters
            </button>
          )}
          <p className="ml-auto text-xs text-muted" aria-live="polite">
            {meta.total} order{meta.total === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {/* Table */}
      {list.isLoading ? (
        <div className="card space-y-3 p-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      ) : list.isError ? (
        <ErrorState title="Could not load orders" message={(list.error as Error)?.message} onRetry={() => void list.refetch()} />
      ) : orders.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<PackageIcon className="h-8 w-8" />}
            title={hasFilters ? 'No orders match these filters' : 'No orders yet'}
            message={hasFilters ? 'Try a different status, payment state or search term.' : 'Orders placed in the store will appear here for fulfilment.'}
            action={
              hasFilters ? (
                <button type="button" className="btn-outline btn-sm" onClick={() => setSp({}, { replace: true })}>
                  Clear filters
                </button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className={clsx('card overflow-hidden transition-opacity', list.isFetching && 'opacity-70')}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left">
              <caption className="sr-only">Orders list</caption>
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-3">Order</th>
                  <th className="px-3 py-3">Customer</th>
                  <th className="px-3 py-3">Placed</th>
                  <th className="px-3 py-3 text-right">Total</th>
                  <th className="px-3 py-3">Payment</th>
                  <th className="px-3 py-3">Fulfilment</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => {
                  const c = customerOf(o);
                  return (
                    <tr key={o._id} className="transition-colors hover:bg-raised/40">
                      <td className="table-cell px-5">
                        <span className="font-mono text-[12.5px] font-semibold text-maroon">{o.orderNumber}</span>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {o.items.reduce((n, i) => n + i.qty, 0)} item{o.items.reduce((n, i) => n + i.qty, 0) === 1 ? '' : 's'} · {gatewayBadge(o)}
                        </p>
                      </td>
                      <td className="table-cell px-3">
                        <p className="max-w-[160px] truncate text-[13px] font-medium text-ink">{c.name}</p>
                        <p className="max-w-[160px] truncate text-[11px] text-muted">{c.email}</p>
                      </td>
                      <td className="table-cell px-3 whitespace-nowrap text-xs text-muted">{formatDate(o.createdAt)}</td>
                      <td className="table-cell px-3 text-right font-semibold tabular-nums">{formatINR(o.total)}</td>
                      <td className="table-cell px-3">
                        <span className={clsx('badge', orderStatusTone[o.paymentStatus] ?? 'bg-ink/[0.06] text-ink/70')}>{statusLabel[o.paymentStatus] ?? o.paymentStatus}</span>
                        <p className="mt-1 text-[10.5px] text-muted">{paymentMethodLabel(o)}</p>
                      </td>
                      <td className="table-cell px-3">
                        <span className={clsx('badge', orderStatusTone[o.fulfillmentStatus] ?? 'bg-ink/[0.06] text-ink/70')}>
                          {statusLabel[o.fulfillmentStatus] ?? o.fulfillmentStatus}
                        </span>
                      </td>
                      <td className="table-cell px-5 text-right">
                        <button type="button" className="btn-soft btn-sm" onClick={() => update({ order: o._id })}>
                          Manage
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {meta.pages > 1 && (
        <nav className="flex items-center justify-center gap-3" aria-label="Orders pagination">
          <button type="button" className="btn-outline btn-sm" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>
            <ChevronLeftIcon className="h-4 w-4" /> Previous
          </button>
          <span className="text-xs text-muted">
            Page {meta.page} of {meta.pages}
          </span>
          <button type="button" className="btn-outline btn-sm" disabled={page >= meta.pages} onClick={() => update({ page: String(page + 1) })}>
            Next <ChevronRightIcon className="h-4 w-4" />
          </button>
        </nav>
      )}

      {openId && <OrderDrawer orderId={openId} fallback={fallback} onClose={() => update({ order: undefined })} />}
    </div>
  );
}
