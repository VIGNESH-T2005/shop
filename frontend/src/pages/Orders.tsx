import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightIcon, ChevronLeftIcon, ChevronRightIcon, PackageIcon } from '../components/Icons';
import { ProductImage } from '../components/ProductImage';
import { Seo } from '../components/Seo';
import { Skeleton } from '../components/Skeleton';
import { EmptyState, ErrorState } from '../components/StateViews';
import { apiList } from '../lib/api';
import { formatDate, formatINR, gatewayBadge, orderStatusTone, paymentMethodLabel, statusLabel } from '../lib/format';
import type { Meta, Order } from '../types';

const PAGE_SIZE = 8;

export default function Orders() {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['orders', page],
    queryFn: () => apiList<Order>(`/orders?page=${page}&limit=${PAGE_SIZE}`),
    placeholderData: (prev) => prev,
  });
  const orders = q.data?.items ?? [];
  const meta: Meta = q.data?.meta ?? { page, limit: PAGE_SIZE, total: 0, pages: 1 };

  return (
    <>
      <Seo title="My Orders | ShopZone" description="Track your ShopZone orders, view invoices and manage deliveries." />
      <div className="border-b border-line bg-raised/70">
        <div className="container-x py-7 sm:py-9">
          <p className="eyebrow mb-1.5">Your purchases</p>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">My orders</h1>
            {meta.total > 0 && (
              <p className="text-sm text-muted">
                {meta.total} order{meta.total === 1 ? '' : 's'} placed
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="container-x py-8">
        {q.isError ? (
          <ErrorState title="Could not load your orders" message={(q.error as Error).message} onRetry={() => void q.refetch()} />
        ) : q.isLoading ? (
          <div className="space-y-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex flex-wrap justify-between gap-3">
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-3 w-48" />
                  </div>
                  <Skeleton className="h-6 w-24 rounded-full" />
                </div>
                <div className="mt-4 flex gap-2">
                  <Skeleton className="h-16 w-14 rounded-xl" />
                  <Skeleton className="h-16 w-14 rounded-xl" />
                  <Skeleton className="h-16 w-14 rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        ) : orders.length === 0 ? (
          <EmptyState
            icon={<PackageIcon className="h-8 w-8" />}
            title="No orders yet"
            message="When you place an order, it will appear here with live status updates, tracking details and GST invoices."
            action={
              <Link to="/shop" className="btn-primary">
                Start shopping
              </Link>
            }
          />
        ) : (
          <>
            <ul className={clsx('space-y-4', q.isFetching && 'opacity-70 transition-opacity')}>
              {orders.map((o) => {
                const images = o.items.slice(0, 4);
                const extra = o.items.length - images.length;
                return (
                  <li key={o._id} className="overflow-hidden rounded-2xl border border-line bg-surface transition-shadow hover:shadow-card">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line bg-raised/40 px-4 py-3.5 sm:px-5">
                      <div>
                        <p className="font-display text-base font-bold text-ink">Order {o.orderNumber}</p>
                        <p className="mt-0.5 text-xs text-muted">
                          Placed on {formatDate(o.createdAt)} · {o.items.reduce((n, i) => n + i.qty, 0)} item{o.items.reduce((n, i) => n + i.qty, 0) === 1 ? '' : 's'} ·{' '}
                          {paymentMethodLabel(o)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={clsx('badge', orderStatusTone[o.fulfillmentStatus] ?? 'bg-ink/[0.06] text-ink/70')}>
                          {statusLabel[o.fulfillmentStatus] ?? o.fulfillmentStatus}
                        </span>
                        <span className={clsx('badge', orderStatusTone[o.paymentStatus] ?? 'bg-ink/[0.06] text-ink/70')}>
                          {statusLabel[o.paymentStatus] ?? o.paymentStatus}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                      <div className="flex min-w-0 items-center gap-2">
                        {images.map((i) => (
                          <span key={`${i.sku}`} className="relative block h-[68px] w-[56px] shrink-0 overflow-hidden rounded-xl border border-line bg-raised">
                            <ProductImage src={i.image} alt={i.title} className="h-full w-full object-cover" />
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
                        <div className="ml-2 hidden min-w-0 md:block">
                          <p className="truncate text-sm font-medium text-ink">{o.items[0]?.title}</p>
                          {o.items.length > 1 && <p className="text-xs text-muted">and {o.items.length - 1} more</p>}
                          <p className="mt-1 text-xs text-muted">{gatewayBadge(o)}</p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 sm:justify-end">
                        <div className="text-left sm:text-right">
                          <p className="text-[11px] uppercase tracking-wider text-muted">Order total</p>
                          <p className="font-display text-lg font-bold tabular-nums text-ink">{formatINR(o.total)}</p>
                        </div>
                        <Link to={`/orders/${o._id}`} className="btn-outline btn-sm shrink-0">
                          View details <ArrowRightIcon className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {meta.pages > 1 && (
              <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Orders pagination">
                <button type="button" className="btn-outline btn-sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  <ChevronLeftIcon className="h-4 w-4" /> Previous
                </button>
                <span className="text-xs text-muted">
                  Page {meta.page} of {meta.pages}
                </span>
                <button type="button" className="btn-outline btn-sm" disabled={page >= meta.pages} onClick={() => setPage((p) => Math.min(meta.pages, p + 1))}>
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
