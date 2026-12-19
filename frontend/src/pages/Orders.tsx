import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertIcon,
  ArrowRightIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PackageIcon,
  TruckIcon,
} from '../components/Icons';
import { ProductImage } from '../components/ProductImage';
import { Seo } from '../components/Seo';
import { Skeleton } from '../components/Skeleton';
import { EmptyState, ErrorState } from '../components/StateViews';
import { apiList } from '../lib/api';
import { formatDate, formatINR, gatewayBadge, orderStatusTone, paymentMethodLabel, statusLabel } from '../lib/format';
import { gsap, prefersReducedMotion } from '../lib/motion';
import type { Meta, Order } from '../types';

const PAGE_SIZE = 6;

type OrderTab = 'all' | 'active' | 'delivered' | 'cancelled';

const TABS: { id: OrderTab; label: string }[] = [
  { id: 'all', label: 'All orders' },
  { id: 'active', label: 'In progress' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
];

const FULFILL_STEPS = ['Placed', 'Confirmed', 'Shipped', 'Delivered'];

function stepIndex(order: Order): number {
  switch (order.fulfillmentStatus) {
    case 'pending':
      return 0;
    case 'confirmed':
    case 'processing':
      return 1;
    case 'shipped':
    case 'out_for_delivery':
      return 2;
    case 'delivered':
      return 3;
    default:
      return -1;
  }
}

export default function Orders() {
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState<OrderTab>('all');

  const q = useQuery({
    queryKey: ['orders', page, tab],
    queryFn: () => {
      const status = tab === 'all' ? '' : `&status=${tab}`;
      return apiList<Order>(`/orders?page=${page}&limit=${PAGE_SIZE}${status}`);
    },
    placeholderData: (prev) => prev,
  });
  const orders = q.data?.items ?? [];
  const meta: Meta = q.data?.meta ?? { page, limit: PAGE_SIZE, total: 0, pages: 1 };

  const selectTab = (next: OrderTab) => {
    setTab(next);
    setPage(1);
  };

  return (
    <>
      <Seo title="My Orders | ShopZone" description="Track your ShopZone orders, view invoices and manage deliveries." />
      <div className="border-b border-line bg-raised/60">
        <div className="container-x py-8 sm:py-10">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="eyebrow mb-1.5">Your purchases</p>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">My orders</h1>
              <p className="mt-2 max-w-xl text-sm text-muted">
                Track deliveries, revisit past purchases and open GST invoices.
              </p>
            </div>
            {meta.total > 0 && (
              <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 shadow-card">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-royal/[0.07] text-royal" aria-hidden="true">
                  <PackageIcon className="h-[18px] w-[18px]" />
                </span>
                <div className="leading-tight">
                  <p className="font-display text-xl font-bold tabular-nums text-ink">{meta.total}</p>
                  <p className="text-[11px] text-muted">
                    {TABS.find((t) => t.id === tab)?.label.toLowerCase() ?? 'orders'}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={tab === t.id}
                onClick={() => selectTab(t.id)}
                className={clsx(
                  'rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors',
                  tab === t.id
                    ? 'border-royal bg-royal text-white shadow-sm'
                    : 'border-line bg-surface text-ink/70 hover:border-royal/40 hover:text-royal',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="container-x py-8">
        {q.isError ? (
          <ErrorState title="Could not load your orders" message={(q.error as Error).message} onRetry={() => void q.refetch()} />
        ) : q.isLoading ? (
          <div className="grid gap-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex flex-wrap justify-between gap-3">
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-3 w-48" />
                  </div>
                  <Skeleton className="h-6 w-24 rounded-full" />
                </div>
                <Skeleton className="mt-5 h-2 w-full rounded-full" />
                <div className="mt-4 flex items-center gap-3">
                  <Skeleton className="h-16 w-14 rounded-xl" />
                  <Skeleton className="h-16 w-14 rounded-xl" />
                  <Skeleton className="h-16 w-14 rounded-xl" />
                  <div className="ml-2 flex-1 space-y-2">
                    <Skeleton className="h-3 w-1/2" />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : orders.length === 0 ? (
          <EmptyState
            icon={<PackageIcon className="h-8 w-8" />}
            title={tab === 'all' ? 'No orders yet' : `No ${tab === 'active' ? 'orders in progress' : tab + ' orders'}`}
            message={
              tab === 'all'
                ? 'When you place an order, it will appear here with live status updates, tracking details and GST invoices.'
                : 'Nothing to show under this filter right now. Check another tab or head back to the shop.'
            }
            action={
              tab === 'all' ? (
                <Link to="/shop" className="btn-primary">
                  Start shopping
                </Link>
              ) : (
                <button type="button" className="btn-outline" onClick={() => selectTab('all')}>
                  Show all orders
                </button>
              )
            }
          />
        ) : (
          <>
            <OrderList key={`${tab}-${page}`} orders={orders} />
            {meta.pages > 1 && (
              <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Orders pagination">
                <button
                  type="button"
                  className="btn-outline btn-sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeftIcon className="h-4 w-4" /> Previous
                </button>
                <span className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-muted">
                  Page {meta.page} of {meta.pages}
                </span>
                <button
                  type="button"
                  className="btn-outline btn-sm"
                  disabled={page >= meta.pages}
                  onClick={() => setPage((p) => Math.min(meta.pages, p + 1))}
                >
                  Next <ChevronRightIcon className="h-4 w-4" />
                </button>
              </nav>
            )}
          </>
        )}
      </div>
    </>
  );
}

function OrderList({ orders }: { orders: Order[] }) {
  const ref = useRef<HTMLUListElement>(null);

  useLayoutEffect(() => {
    if (!ref.current || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '[data-order-card]',
        { y: 22, autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.6,
          ease: 'power3.out',
          stagger: 0.07,
          scrollTrigger: { trigger: ref.current, start: 'top 92%', once: true },
        },
      );
    }, ref);
    return () => ctx.revert();
  }, []);

  return (
    <ul ref={ref} className="space-y-4">
      {orders.map((o) => (
        <OrderCard key={o._id} order={o} />
      ))}
    </ul>
  );
}

function OrderCard({ order: o }: { order: Order }) {
  const images = o.items.slice(0, 4);
  const extra = o.items.length - images.length;
  const units = o.items.reduce((n, i) => n + i.qty, 0);
  const current = stepIndex(o);
  const isCancelled = o.fulfillmentStatus === 'cancelled';

  return (
    <li
      data-order-card
      className="group overflow-hidden rounded-2xl border border-line bg-surface transition-shadow duration-300 hover:shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-raised/35 px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-royal/[0.07] text-royal"
            aria-hidden="true"
          >
            <PackageIcon className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-display text-[15px] font-bold tracking-tight text-ink">
              Order {o.orderNumber}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              Placed {formatDate(o.createdAt)} · {paymentMethodLabel(o)} · {gatewayBadge(o)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={clsx('badge', orderStatusTone[o.paymentStatus] ?? 'bg-ink/[0.06] text-ink/70')}>
            {statusLabel[o.paymentStatus] ?? o.paymentStatus}
          </span>
          <span className={clsx('badge', orderStatusTone[o.fulfillmentStatus] ?? 'bg-ink/[0.06] text-ink/70')}>
            {statusLabel[o.fulfillmentStatus] ?? o.fulfillmentStatus}
          </span>
        </div>
      </div>

      <div className="grid gap-5 px-4 py-4 sm:px-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              {images.map((i) => (
                <span
                  key={i.sku}
                  className="relative block h-[68px] w-[56px] shrink-0 overflow-hidden rounded-xl border border-line bg-raised"
                >
                  <ProductImage
                    src={i.image}
                    alt={i.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                  <span className="absolute bottom-0 right-0 rounded-tl-lg bg-ink/75 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                    ×{i.qty}
                  </span>
                </span>
              ))}
              {extra > 0 && (
                <span className="flex h-[68px] w-[56px] shrink-0 items-center justify-center rounded-xl border border-dashed border-line bg-raised/50 text-xs font-semibold text-muted">
                  +{extra}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{o.items[0]?.title}</p>
              {o.items.length > 1 && <p className="mt-0.5 text-xs text-muted">and {o.items.length - 1} more</p>}
              {(o.trackingNumber || o.trackingCarrier) && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
                  <TruckIcon className="h-3.5 w-3.5 shrink-0 text-copper" />
                  <span className="truncate">
                    {o.trackingCarrier ? `${o.trackingCarrier} · ` : ''}
                    <span className="font-medium text-ink">{o.trackingNumber}</span>
                    {o.simulatedTracking ? ' (simulated)' : ''}
                  </span>
                </p>
              )}
            </div>
          </div>

          {isCancelled ? (
            <p className="mt-4 inline-flex items-center gap-2 rounded-lg border border-danger/20 bg-danger/[0.05] px-3 py-1.5 text-xs font-medium text-danger">
              <AlertIcon className="h-3.5 w-3.5" />
              Cancelled{o.cancelReason ? ` — ${o.cancelReason}` : ''}
            </p>
          ) : (
            <ol className="mt-4 flex items-center" aria-label={`Order status: ${statusLabel[o.fulfillmentStatus] ?? o.fulfillmentStatus}`}>
              {FULFILL_STEPS.map((label, idx) => {
                const done = idx <= current;
                const isCurrent = idx === current;
                return (
                  <li key={label} className={clsx('flex items-center', idx < FULFILL_STEPS.length - 1 && 'flex-1')}>
                    <span className="flex items-center gap-1.5">
                      <span
                        className={clsx(
                          'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[9px] font-bold',
                          done ? 'border-royal bg-royal text-white' : 'border-line bg-surface text-muted',
                          isCurrent && 'ring-4 ring-royal/10',
                        )}
                      >
                        {done ? <CheckIcon className="h-3 w-3" /> : idx + 1}
                      </span>
                      <span className={clsx('hidden text-[11px] sm:inline', done ? 'font-medium text-ink' : 'text-muted')}>
                        {label}
                      </span>
                    </span>
                    {idx < FULFILL_STEPS.length - 1 && (
                      <span
                        className={clsx('mx-2 h-px min-w-[10px] flex-1', idx < current ? 'bg-royal/40' : 'bg-line')}
                        aria-hidden="true"
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <div className="flex items-center justify-between gap-5 border-t border-line/70 pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
          <div className="text-left lg:text-right">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">Order total</p>
            <p className="mt-0.5 font-display text-xl font-bold tabular-nums text-ink">{formatINR(o.total)}</p>
            <p className="mt-0.5 text-[11px] text-muted">
              {units} item{units === 1 ? '' : 's'}
            </p>
          </div>
          <Link to={`/orders/${o._id}`} className="btn-outline btn-sm shrink-0">
            View details <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </li>
  );
}
