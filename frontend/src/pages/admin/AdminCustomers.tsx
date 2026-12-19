import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Drawer } from '../../components/Drawer';
import {
  AlertIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  MapPinIcon,
  PackageIcon,
  SearchIcon,
  ShieldIcon,
  UsersIcon,
} from '../../components/Icons';
import { Seo } from '../../components/Seo';
import { Skeleton } from '../../components/Skeleton';
import { EmptyState, ErrorState, Spinner } from '../../components/StateViews';
import { api, apiList, ApiError, qs } from '../../lib/api';
import { formatDate, formatINR, orderStatusTone, statusLabel } from '../../lib/format';
import { useAuth } from '../../store/auth';
import { toast } from '../../store/ui';
import type { AdminUser, AdminUserDetail, Meta, Order } from '../../types';

const PAGE_SIZE = 15;

function errorText(e: unknown) {
  if (e instanceof ApiError && e.details?.length) return e.details.map((d) => d.message).join(' ');
  return (e as Error)?.message || 'Something went wrong.';
}

function initialsOf(name?: string) {
  return (
    (name ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || 'U'
  );
}

/* ------------------------------ Customer drawer ----------------------------- */

function CustomerDrawer({ userId, onClose, fallback }: { userId: string; onClose: () => void; fallback?: AdminUser }) {
  const qc = useQueryClient();
  const me = useAuth((s) => s.user);
  const [role, setRole] = useState<'customer' | 'admin'>('customer');
  const [active, setActive] = useState(true);
  const [error, setError] = useState('');

  const q = useQuery({
    queryKey: ['admin-user', userId],
    queryFn: () => api<AdminUserDetail>(`/admin/users/${userId}`),
    enabled: Boolean(userId),
  });
  const detail = q.data;
  const user = detail?.user;
  const isSelf = Boolean(me && (me.id === userId || me.id === user?._id));

  useEffect(() => {
    if (user) {
      setRole(user.role);
      setActive(user.isActive);
      setError('');
    }
  }, [user]);

  const save = useMutation({
    mutationFn: () => api(`/admin/users/${userId}`, { method: 'PATCH', body: { role, isActive: active } }),
    onSuccess: () => {
      toast.success('Customer account updated.');
      void qc.invalidateQueries({ queryKey: ['admin-user', userId] });
      void qc.invalidateQueries({ queryKey: ['admin-users'] });
      void qc.invalidateQueries({ queryKey: ['admin-stats'] });
    },
    onError: (e) => setError(errorText(e)),
  });

  const dirty = Boolean(user && (user.role !== role || user.isActive !== active));
  const demotingSelf = Boolean(isSelf && (role === 'customer' || !active));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!dirty) return;
    if (demotingSelf) {
      setError('You cannot remove your own admin access or deactivate your own account.');
      return;
    }
    if (!active && user?.isActive) {
      if (!window.confirm(`Deactivate ${user.name}? They will be signed out everywhere and cannot sign in until reactivated.`)) return;
    }
    save.mutate();
  };

  return (
    <Drawer
      open={Boolean(userId)}
      onClose={onClose}
      title={user ? user.name : fallback?.name ?? 'Loading customer…'}
      subtitle={user ? user.email : fallback?.email}
      width="max-w-3xl"
    >
      {q.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-40 w-full rounded-2xl" />
          <Skeleton className="h-48 w-full rounded-2xl" />
        </div>
      ) : q.isError || !detail ? (
        <ErrorState title="Could not load this customer" message={(q.error as Error)?.message} onRetry={() => void q.refetch()} />
      ) : (
        <div className="space-y-5">
          {/* Snapshot */}
          <section className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-maroon font-display text-base font-extrabold text-white" aria-hidden="true">
                  {initialsOf(detail.user.name)}
                </span>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-display text-lg font-bold text-ink">
                    {detail.user.name}
                    {detail.user.role === 'admin' ? (
                      <span className="badge bg-forest/10 text-forest">
                        <ShieldIcon className="h-3 w-3" /> Admin
                      </span>
                    ) : (
                      <span className="badge bg-raised text-ink/70">Customer</span>
                    )}
                    {detail.user.isActive ? (
                      <span className="badge bg-ok/10 text-ok">Active</span>
                    ) : (
                      <span className="badge bg-danger/10 text-danger">Disabled</span>
                    )}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    Joined {formatDate(detail.user.createdAt)} ·{' '}
                    {detail.user.emailVerified ? (
                      <span className="inline-flex items-center gap-1 text-ok">
                        <CheckIcon className="h-3 w-3" /> Email verified
                      </span>
                    ) : (
                      <span className="text-[#8a6100]">Email not verified</span>
                    )}
                  </p>
                </div>
              </div>
              <dl className="flex gap-5 text-right">
                <div>
                  <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Orders</dt>
                  <dd className="mt-0.5 font-display text-2xl font-extrabold tabular-nums text-ink">{detail.stats.orders}</dd>
                </div>
                <div>
                  <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Total spent</dt>
                  <dd className="mt-0.5 font-display text-2xl font-extrabold tabular-nums text-ink">{formatINR(detail.stats.spent)}</dd>
                </div>
              </dl>
            </div>
          </section>

          {/* Account controls */}
          <section className="rounded-2xl border border-line bg-surface p-5" aria-labelledby="customer-access-title">
            <h3 id="customer-access-title" className="font-display text-base font-bold text-ink">
              Access &amp; role
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Administrators can manage orders, products, coupons and customers. Deactivated accounts are signed out immediately and cannot sign in.
            </p>
            <form onSubmit={submit} className="mt-4 space-y-3.5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="customer-role" className="label">
                    Role
                  </label>
                  <select
                    id="customer-role"
                    className="input"
                    value={role}
                    onChange={(e) => {
                      setRole(e.target.value as 'customer' | 'admin');
                      if (error) setError('');
                    }}
                    disabled={save.isPending}
                  >
                    <option value="customer">Customer — can shop and view own orders</option>
                    <option value="admin">Admin — full store management access</option>
                  </select>
                </div>
                <div>
                  <span className="label">Account status</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActive(true);
                        if (error) setError('');
                      }}
                      className={clsx('flex-1 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors', active ? 'border-ok/40 bg-ok/10 text-ok' : 'border-line bg-surface text-muted hover:border-ink/20')}
                      aria-pressed={active}
                      disabled={save.isPending}
                    >
                      Active
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActive(false);
                        if (error) setError('');
                      }}
                      className={clsx('flex-1 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors', !active ? 'border-danger/40 bg-danger/10 text-danger' : 'border-line bg-surface text-muted hover:border-ink/20')}
                      aria-pressed={!active}
                      disabled={save.isPending}
                    >
                      Deactivated
                    </button>
                  </div>
                </div>
              </div>

              {isSelf && (
                <p className="flex items-start gap-2 rounded-xl bg-raised/70 px-3.5 py-2.5 text-[11px] leading-relaxed text-muted">
                  <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
                  This is your own account. For safety you cannot demote yourself or deactivate your own access.
                </p>
              )}
              {error && (
                <p className="rounded-xl border border-danger/25 bg-danger/[0.05] px-3.5 py-2.5 text-xs font-medium text-danger" role="alert">
                  {error}
                </p>
              )}
              <button type="submit" className="btn-primary btn-sm" disabled={!dirty || save.isPending || demotingSelf}>
                {save.isPending && <Spinner className="h-3.5 w-3.5" />}
                Save access changes
              </button>
            </form>
          </section>

          {/* Addresses */}
          <section className="rounded-2xl border border-line bg-surface p-5" aria-labelledby="customer-addresses-title">
            <h3 id="customer-addresses-title" className="flex items-center gap-2 font-display text-base font-bold text-ink">
              <MapPinIcon className="h-4 w-4 text-saffron" /> Saved addresses ({detail.user.addresses?.length ?? 0})
            </h3>
            {!detail.user.addresses?.length ? (
              <p className="mt-2 text-xs text-muted">This customer has not saved any addresses yet.</p>
            ) : (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {detail.user.addresses.map((a, idx) => (
                  <div key={a._id ?? idx} className="rounded-xl border border-line bg-bg/60 p-3.5 text-xs leading-relaxed">
                    <p className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-ink">
                      {a.label || a.fullName}
                      {a.isDefault && <span className="badge bg-ok/10 text-ok">Default</span>}
                    </p>
                    {a.label && <p className="font-medium text-ink/80">{a.fullName}</p>}
                    <p className="mt-1 text-muted">
                      {a.line1}
                      {a.line2 ? `, ${a.line2}` : ''}
                    </p>
                    <p className="text-muted">
                      {a.city}, {a.state} — {a.postalCode}
                    </p>
                    <p className="text-muted">India · +91 {a.phone}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Orders */}
          <section className="rounded-2xl border border-line bg-surface p-5" aria-labelledby="customer-orders-title">
            <div className="flex items-center justify-between gap-3">
              <h3 id="customer-orders-title" className="flex items-center gap-2 font-display text-base font-bold text-ink">
                <PackageIcon className="h-4 w-4 text-saffron" /> Order history
              </h3>
              {detail.orders.length > 0 && (
                <Link to="/admin/orders" className="text-xs font-semibold text-maroon underline-offset-4 hover:underline" onClick={onClose}>
                  Open orders manager
                </Link>
              )}
            </div>
            {detail.orders.length === 0 ? (
              <p className="mt-2 text-xs text-muted">No orders placed yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line/70">
                {detail.orders.map((o: Order) => {
                  const qty = o.items.reduce((n, i) => n + i.qty, 0);
                  return (
                    <li key={o._id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link to={`/admin/orders?order=${o._id}`} onClick={onClose} className="font-mono text-[12.5px] font-semibold text-maroon hover:underline">
                          {o.orderNumber}
                        </Link>
                        <span className="text-[13px] font-semibold tabular-nums text-ink">{formatINR(o.total)}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                        <span>{formatDate(o.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {qty} item{qty === 1 ? '' : 's'}
                        </span>
                        <span className={clsx('badge', orderStatusTone[o.paymentStatus] ?? 'bg-ink/[0.06] text-ink/70')}>
                          {statusLabel[o.paymentStatus] ?? o.paymentStatus}
                        </span>
                        <span className={clsx('badge', orderStatusTone[o.fulfillmentStatus] ?? 'bg-ink/[0.06] text-ink/70')}>
                          {statusLabel[o.fulfillmentStatus] ?? o.fulfillmentStatus}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </Drawer>
  );
}

/* ---------------------------------- Page ---------------------------------- */

export default function AdminCustomers() {
  const [sp, setSp] = useSearchParams();
  const page = Math.max(1, Number(sp.get('page')) || 1);
  const q = sp.get('q') ?? '';
  const openId = sp.get('user') ?? '';
  const [search, setSearch] = useState(q);

  useEffect(() => setSearch(q), [q]);

  const params = { page, limit: PAGE_SIZE, q: q || undefined };
  const list = useQuery({
    queryKey: ['admin-users', params],
    queryFn: () => apiList<AdminUser>(`/admin/users${qs(params)}`),
    placeholderData: (prev) => prev,
  });
  const users = list.data?.items ?? [];
  const meta: Meta = list.data?.meta ?? { page, limit: PAGE_SIZE, total: 0, pages: 1 };
  const fallback = users.find((u) => u._id === openId);

  const update = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === '') next.delete(k);
      else next.set(k, v);
    }
    if (!('page' in patch)) next.delete('page');
    setSp(next, { replace: true });
  };

  const submitSearch = (e: FormEvent) => {
    e.preventDefault();
    update({ q: search.trim() || undefined });
  };

  return (
    <div className="space-y-5">
      <Seo title="Admin Customers | ShopZone" description="Manage ShopZone customer accounts." />

      <div className="card flex flex-wrap items-end gap-3 p-4 sm:p-5">
        <form onSubmit={submitSearch} className="relative min-w-[200px] flex-1 sm:max-w-xs" role="search">
          <label htmlFor="admin-customer-search" className="sr-only">
            Search customers
          </label>
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            id="admin-customer-search"
            type="search"
            className="input py-2 pl-9 text-[13px]"
            placeholder="Search name or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </form>
        {q && (
          <button type="button" className="btn-ghost btn-sm text-maroon" onClick={() => update({ q: undefined })}>
            Clear search
          </button>
        )}
        <p className="ml-auto text-xs text-muted" aria-live="polite">
          {meta.total} account{meta.total === 1 ? '' : 's'}
        </p>
      </div>

      {list.isLoading ? (
        <div className="card space-y-3 p-5">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : list.isError ? (
        <ErrorState title="Could not load customers" message={(list.error as Error)?.message} onRetry={() => void list.refetch()} />
      ) : users.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<UsersIcon className="h-8 w-8" />}
            title={q ? 'No customers match your search' : 'No customers yet'}
            message={q ? 'Try a different name or email address.' : 'Registered shoppers will appear here.'}
            action={
              q ? (
                <button type="button" className="btn-outline btn-sm" onClick={() => update({ q: undefined })}>
                  Clear search
                </button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className={clsx('card overflow-hidden transition-opacity', list.isFetching && 'opacity-70')}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left">
              <caption className="sr-only">Customer accounts</caption>
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-3 py-3">Role</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Joined</th>
                  <th className="px-3 py-3 text-right">Orders</th>
                  <th className="px-3 py-3 text-right">Total spent</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u._id} className="transition-colors hover:bg-raised/40">
                    <td className="table-cell px-5">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-maroon/[0.08] font-display text-xs font-bold text-maroon" aria-hidden="true">
                          {initialsOf(u.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="max-w-[190px] truncate text-[13px] font-semibold text-ink">{u.name}</p>
                          <p className="max-w-[190px] truncate text-[11px] text-muted">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="table-cell px-3">
                      {u.role === 'admin' ? (
                        <span className="badge bg-forest/10 text-forest">
                          <ShieldIcon className="h-3 w-3" /> Admin
                        </span>
                      ) : (
                        <span className="badge bg-raised text-ink/70">Customer</span>
                      )}
                    </td>
                    <td className="table-cell px-3">
                      <span className={clsx('badge', u.isActive ? 'bg-ok/10 text-ok' : 'bg-danger/10 text-danger')}>{u.isActive ? 'Active' : 'Disabled'}</span>
                      {u.emailVerified && <p className="mt-1 text-[10.5px] text-muted">Email verified</p>}
                    </td>
                    <td className="table-cell px-3 whitespace-nowrap text-xs text-muted">{formatDate(u.createdAt)}</td>
                    <td className="table-cell px-3 text-right tabular-nums text-ink/85">{u.ordersCount ?? 0}</td>
                    <td className="table-cell px-3 text-right font-semibold tabular-nums text-ink">{formatINR(u.totalSpent ?? 0)}</td>
                    <td className="table-cell px-5 text-right">
                      <button type="button" className="btn-soft btn-sm" onClick={() => update({ user: u._id })}>
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {meta.pages > 1 && (
        <nav className="flex items-center justify-center gap-3" aria-label="Customers pagination">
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

      {openId && <CustomerDrawer userId={openId} fallback={fallback} onClose={() => update({ user: undefined })} />}
    </div>
  );
}
