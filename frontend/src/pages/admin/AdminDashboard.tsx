import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertIcon, ArrowRightIcon, BagIcon, BanknoteIcon, ChartIcon, PackageIcon, TruckIcon, UsersIcon } from '../../components/Icons';
import { ProductImage } from '../../components/ProductImage';
import { Seo } from '../../components/Seo';
import { Skeleton } from '../../components/Skeleton';
import { ErrorState } from '../../components/StateViews';
import { api } from '../../lib/api';
import { formatDate, formatINR, statusLabel } from '../../lib/format';
import type { AdminStats } from '../../types';

const AXIS = { stroke: '#9c8f7e', fontSize: 11 };
const TOOLTIP_STYLE = {
  contentStyle: { background: '#ffffff', border: '1px solid #EADFCB', borderRadius: 12, color: '#252525', fontSize: 12, boxShadow: '0 8px 24px rgb(37 37 37 / 0.08)' },
  labelStyle: { color: '#6E6358', fontWeight: 600 },
};

export default function AdminDashboard() {
  const q = useQuery({ queryKey: ['admin-stats'], queryFn: () => api<AdminStats>('/admin/stats') });

  if (q.isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-2xl" />
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (q.isError || !q.data) {
    return <ErrorState title="Could not load store analytics" message={(q.error as Error)?.message} onRetry={() => void q.refetch()} />;
  }

  const s = q.data;
  const chartData = s.revenueByDay.map((d) => ({
    date: d.date,
    label: formatDate(`${d.date}T00:00:00`),
    revenue: d.revenue / 100,
    orders: d.orders,
  }));
  const statusTotal = s.statusBreakdown.reduce((n, x) => n + x.count, 0) || 1;
  const maxStatus = Math.max(1, ...s.statusBreakdown.map((x) => x.count));

  const kpis = [
    {
      label: 'Net revenue',
      value: formatINR(s.totalRevenue),
      hint: `From ${s.paidOrders} paid order${s.paidOrders === 1 ? '' : 's'} (net of refunds)`,
      icon: <BanknoteIcon className="h-5 w-5" />,
      tone: 'bg-ok/10 text-ok',
    },
    {
      label: 'Total orders',
      value: String(s.totalOrders),
      hint: `${s.toFulfil} awaiting fulfilment`,
      icon: <PackageIcon className="h-5 w-5" />,
      tone: 'bg-maroon/[0.08] text-maroon',
    },
    {
      label: 'Customers',
      value: String(s.customers),
      hint: 'Registered customer accounts',
      icon: <UsersIcon className="h-5 w-5" />,
      tone: 'bg-saffron/[0.12] text-[#b04a19]',
    },
    {
      label: 'Live products',
      value: String(s.products),
      hint: 'Listings in the catalogue',
      icon: <BagIcon className="h-5 w-5" />,
      tone: 'bg-forest/10 text-forest',
    },
  ];

  return (
    <div className="space-y-6">
      <Seo title="Admin Overview | ShopZone" description="ShopZone admin dashboard." />

      {/* Alerts row */}
      {(s.toFulfil > 0 || s.codPending > 0) && (
        <div className="flex flex-wrap items-center gap-3">
          {s.toFulfil > 0 && (
            <Link to="/admin/orders?status=confirmed" className="inline-flex items-center gap-2 rounded-full border border-saffron/30 bg-saffron/[0.08] px-4 py-2 text-xs font-semibold text-[#8f3d14] transition-colors hover:bg-saffron/[0.14]">
              <TruckIcon className="h-4 w-4" /> {s.toFulfil} order{s.toFulfil === 1 ? '' : 's'} to confirm or pack <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          )}
          {s.codPending > 0 && (
            <Link to="/admin/orders?paymentStatus=pending" className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink/75 transition-colors hover:border-maroon/30">
              <BanknoteIcon className="h-4 w-4 text-maroon" /> {s.codPending} COD payment{s.codPending === 1 ? '' : 's'} pending
            </Link>
          )}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="card p-5">
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">{k.label}</p>
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${k.tone}`}>{k.icon}</span>
            </div>
            <p className="mt-2 font-display text-[28px] font-extrabold tabular-nums leading-none tracking-tight text-ink">{k.value}</p>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">{k.hint}</p>
          </div>
        ))}
      </div>

      {/* Revenue chart */}
      <section className="card p-5 sm:p-6" aria-labelledby="revenue-chart-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="revenue-chart-title" className="flex items-center gap-2 font-display text-lg font-bold text-ink">
              <ChartIcon className="h-[18px] w-[18px] text-maroon" /> Revenue, last 30 days
            </h2>
            <p className="mt-0.5 text-xs text-muted">Net collected revenue (paid orders minus refunds) in Indian Rupees.</p>
          </div>
          {chartData.length > 0 && (
            <span className="badge bg-raised text-ink/70">
              {chartData.reduce((n, d) => n + d.orders, 0)} orders in period
            </span>
          )}
        </div>

        {chartData.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-raised/40 py-14 text-center">
            <ChartIcon className="h-7 w-7 text-muted/60" />
            <p className="mt-3 text-sm font-semibold text-ink">No paid orders in the last 30 days</p>
            <p className="mt-1 text-xs text-muted">Revenue will appear here as soon as orders are paid.</p>
          </div>
        ) : (
          <div className="mt-5 h-64 w-full sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#7B1835" stopOpacity={0.24} />
                    <stop offset="100%" stopColor="#7B1835" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#EADFCB" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" {...AXIS} tickLine={false} axisLine={{ stroke: '#EADFCB' }} tickFormatter={(v: string) => v.replace(/, \d{4}$/, '')} minTickGap={24} />
                <YAxis {...AXIS} tickLine={false} axisLine={false} width={54} tickFormatter={(v: number) => `₹${v >= 1000 ? `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k` : v}`} />
                <Tooltip
                  {...TOOLTIP_STYLE}
                  formatter={(value: number, _name, item) => [`${formatINR(Math.round(value * 100))}`, `${(item?.payload as { orders?: number })?.orders ?? 0} orders`]}
                  labelFormatter={(label: string) => label}
                />
                <Area type="monotone" dataKey="revenue" stroke="#7B1835" strokeWidth={2.5} fill="url(#revenueFill)" dot={false} activeDot={{ r: 4, fill: '#7B1835', stroke: '#fff', strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* Recent orders */}
        <section className="card overflow-hidden" aria-labelledby="recent-orders-title">
          <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6">
            <div>
              <h2 id="recent-orders-title" className="font-display text-lg font-bold text-ink">
                Recent orders
              </h2>
              <p className="mt-0.5 text-xs text-muted">Latest activity across the store.</p>
            </div>
            <Link to="/admin/orders" className="text-xs font-semibold text-maroon underline-offset-4 hover:underline">
              View all
            </Link>
          </div>
          {s.recentOrders.length === 0 ? (
            <p className="border-t border-line px-6 py-10 text-center text-sm text-muted">No orders have been placed yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left">
                <thead className="table-head">
                  <tr>
                    <th className="px-5 py-2.5 sm:px-6">Order</th>
                    <th className="px-3 py-2.5">Customer</th>
                    <th className="px-3 py-2.5 text-right">Total</th>
                    <th className="px-3 py-2.5">Payment</th>
                    <th className="px-5 py-2.5 sm:px-6">Fulfilment</th>
                  </tr>
                </thead>
                <tbody>
                  {s.recentOrders.map((o) => (
                    <tr key={o._id} className="transition-colors hover:bg-raised/40">
                      <td className="table-cell px-5 sm:px-6">
                        <Link to={`/admin/orders?order=${o._id}`} className="font-mono text-[12.5px] font-semibold text-maroon hover:underline">
                          {o.orderNumber}
                        </Link>
                        <p className="mt-0.5 text-[11px] text-muted">{formatDate(o.createdAt)}</p>
                      </td>
                      <td className="table-cell px-3">
                        <p className="max-w-[150px] truncate text-[13px] font-medium text-ink">{o.customerName || 'Guest'}</p>
                        <p className="max-w-[150px] truncate text-[11px] text-muted">{o.email}</p>
                      </td>
                      <td className="table-cell px-3 text-right font-semibold tabular-nums">{formatINR(o.total)}</td>
                      <td className="table-cell px-3">
                        <span className={`badge ${o.paymentStatus === 'paid' ? 'bg-ok/10 text-ok' : o.paymentStatus === 'pending' ? 'bg-gold/15 text-[#8a6100]' : o.paymentStatus === 'failed' ? 'bg-danger/10 text-danger' : 'bg-ink/[0.07] text-ink/70'}`}>
                          {statusLabel[o.paymentStatus] ?? o.paymentStatus}
                        </span>
                      </td>
                      <td className="table-cell px-5 sm:px-6">
                        <span className="text-[12.5px] text-ink/80">{statusLabel[o.fulfillmentStatus] ?? o.fulfillmentStatus}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Status breakdown */}
        <section className="card p-5 sm:p-6" aria-labelledby="status-breakdown-title">
          <h2 id="status-breakdown-title" className="font-display text-lg font-bold text-ink">
            Orders by status
          </h2>
          <p className="mt-0.5 text-xs text-muted">Fulfilment pipeline across {statusTotal} order{statusTotal === 1 ? '' : 's'}.</p>
          {s.statusBreakdown.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">No orders yet.</p>
          ) : (
            <ul className="mt-5 space-y-3.5">
              {s.statusBreakdown
                .slice()
                .sort((a, b) => b.count - a.count)
                .map((row) => (
                  <li key={row.status}>
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="font-medium text-ink/85">{statusLabel[row.status] ?? row.status}</span>
                      <span className="tabular-nums text-muted">
                        {row.count} <span className="text-muted/70">· {Math.round((row.count / statusTotal) * 100)}%</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-raised">
                      <div
                        className={`h-full rounded-full ${row.status === 'cancelled' ? 'bg-danger/70' : row.status === 'delivered' ? 'bg-ok/80' : 'bg-maroon/75'}`}
                        style={{ width: `${Math.max(6, (row.count / maxStatus) * 100)}%` }}
                      />
                    </div>
                  </li>
                ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        {/* Top products */}
        <section className="card p-5 sm:p-6" aria-labelledby="top-products-title">
          <h2 id="top-products-title" className="font-display text-lg font-bold text-ink">
            Bestsellers by units sold
          </h2>
          <p className="mt-0.5 text-xs text-muted">Top products across paid orders.</p>
          {s.topProducts.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">Sales will appear here once orders are paid.</p>
          ) : (
            <ol className="mt-4 space-y-3">
              {s.topProducts.map((p, idx) => (
                <li key={p.productId} className="flex items-center gap-3.5">
                  <span className="w-5 shrink-0 text-center font-display text-sm font-bold text-muted/70">{idx + 1}</span>
                  <span className="block h-12 w-11 shrink-0 overflow-hidden rounded-lg border border-line bg-raised">
                    <ProductImage src={p.image} alt="" className="h-full w-full object-cover" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-1 text-[13px] font-semibold text-ink">{p.title}</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {p.units} unit{p.units === 1 ? '' : 's'} sold · {formatINR(p.revenue)} revenue
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Low stock */}
        <section className="card p-5 sm:p-6" aria-labelledby="low-stock-title">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="low-stock-title" className="flex items-center gap-2 font-display text-lg font-bold text-ink">
                <AlertIcon className="h-[18px] w-[18px] text-saffron" /> Low stock alerts
              </h2>
              <p className="mt-0.5 text-xs text-muted">Variants with 5 or fewer units remaining.</p>
            </div>
            {s.lowStock.length > 0 && <span className="badge bg-saffron/12 text-[#a84817]">{s.lowStock.length}</span>}
          </div>
          {s.lowStock.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">Everything is well stocked.</p>
          ) : (
            <ul className="mt-4 max-h-[320px] divide-y divide-line/70 overflow-y-auto pr-1">
              {s.lowStock.map((l) => (
                <li key={`${l._id}-${l.sku}`} className="flex items-center gap-3 py-2.5 first:pt-0">
                  <span className="block h-11 w-10 shrink-0 overflow-hidden rounded-lg border border-line bg-raised">
                    <ProductImage src={l.image} alt="" className="h-full w-full object-cover" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link to={`/product/${l.slug}`} className="line-clamp-1 text-[13px] font-semibold text-ink hover:text-maroon">
                      {l.title}
                    </Link>
                    <p className="font-mono text-[11px] text-muted">{l.sku}</p>
                  </div>
                  <span className={`badge shrink-0 ${l.stock === 0 ? 'bg-danger/10 text-danger' : 'bg-saffron/12 text-[#a84817]'}`}>{l.stock === 0 ? 'Out of stock' : `${l.stock} left`}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <p className="text-center text-[11px] text-muted">
        Figures are computed live from the database. Revenue includes paid demo and Stripe test-mode orders, net of refunds.
      </p>
    </div>
  );
}
