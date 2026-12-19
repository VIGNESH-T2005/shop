import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Drawer } from '../../components/Drawer';
import { ClockIcon, PencilIcon, PlusIcon, SearchIcon, TagIcon, TicketIcon, TrashIcon } from '../../components/Icons';
import { Reveal } from '../../components/Reveal';
import { Seo } from '../../components/Seo';
import { Skeleton } from '../../components/Skeleton';
import { EmptyState, ErrorState, Spinner } from '../../components/StateViews';
import { api, ApiError } from '../../lib/api';
import { formatDate, formatINR, paiseToRupees, rupeesToPaise } from '../../lib/format';
import { toast } from '../../store/ui';
import type { Coupon } from '../../types';

function errorText(e: unknown) {
  if (e instanceof ApiError && e.details?.length) return e.details.map((d) => `${d.path.replace(/^\//, '') || 'field'}: ${d.message}`).join(' · ');
  return (e as Error)?.message || 'Something went wrong.';
}

interface FormState {
  id?: string;
  code: string;
  description: string;
  type: 'percent' | 'fixed';
  value: string;
  minSubtotal: string;
  maxDiscount: string;
  expiresAt: string;
  usageLimit: string;
  isActive: boolean;
}

const blank = (): FormState => ({
  code: '',
  description: '',
  type: 'percent',
  value: '',
  minSubtotal: '',
  maxDiscount: '',
  expiresAt: '',
  usageLimit: '',
  isActive: true,
});

const toForm = (c: Coupon): FormState => ({
  id: c._id,
  code: c.code,
  description: c.description ?? '',
  type: c.type,
  value: c.type === 'percent' ? String(c.value) : paiseToRupees(c.value),
  minSubtotal: c.minSubtotal ? paiseToRupees(c.minSubtotal) : '',
  maxDiscount: paiseToRupees(c.maxDiscount),
  expiresAt: c.expiresAt ? c.expiresAt.slice(0, 10) : '',
  usageLimit: c.usageLimit ? String(c.usageLimit) : '',
  isActive: c.isActive,
});

/** Serialises a coupon into the full body the API expects. Used by the editor and the quick enable/disable toggle. */
function toBody(c: Coupon, patch: { isActive?: boolean } = {}) {
  return {
    code: c.code,
    ...(c.description ? { description: c.description } : {}),
    type: c.type,
    value: c.value,
    minSubtotal: c.minSubtotal,
    ...(c.maxDiscount ? { maxDiscount: c.maxDiscount } : {}),
    ...(c.expiresAt ? { expiresAt: c.expiresAt } : {}),
    ...(c.usageLimit ? { usageLimit: c.usageLimit } : {}),
    isActive: patch.isActive ?? c.isActive,
  };
}

function couponStatus(c: Coupon): { label: string; tone: string } {
  if (!c.isActive) return { label: 'Disabled', tone: 'bg-ink/[0.07] text-ink/60' };
  if (c.expiresAt && new Date(c.expiresAt).getTime() < Date.now()) return { label: 'Expired', tone: 'bg-danger/10 text-danger' };
  if (c.usageLimit !== undefined && c.usedCount >= c.usageLimit) return { label: 'Limit reached', tone: 'bg-gold/15 text-[#7a5a12]' };
  return { label: 'Active', tone: 'bg-ok/10 text-ok' };
}

type CouponFilter = 'all' | 'active' | 'paused' | 'finished';
type CouponGroup = Exclude<CouponFilter, 'all'>;

function couponGroup(c: Coupon): CouponGroup {
  if (!c.isActive) return 'paused';
  return couponStatus(c).label === 'Active' ? 'active' : 'finished';
}

const FILTERS: { id: CouponFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'paused', label: 'Paused' },
  { id: 'finished', label: 'Finished' },
];

function CouponDrawer({ open, initial, onClose }: { open: boolean; initial: FormState | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState<FormState>(initial ?? blank());
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setF(initial ?? blank());
      setError('');
    }
  }, [open, initial]);

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<Coupon>(f.id ? `/admin/coupons/${f.id}` : '/admin/coupons', { method: f.id ? 'PUT' : 'POST', body }),
    onSuccess: () => {
      toast.success(f.id ? 'Coupon updated.' : 'Coupon created.');
      void qc.invalidateQueries({ queryKey: ['admin-coupons'] });
      onClose();
    },
    onError: (e) => setError(errorText(e)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const code = f.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,40}$/.test(code)) return setError('Coupon code must be 3–40 characters using letters, numbers, dashes or underscores.');
    let value: number;
    if (f.type === 'percent') {
      value = Number(f.value);
      if (!Number.isInteger(value) || value < 1 || value > 100) return setError('Percentage discount must be a whole number between 1 and 100.');
    } else {
      value = rupeesToPaise(f.value);
      if (!Number.isFinite(value) || value < 1) return setError('Enter a valid fixed discount in rupees.');
      value = Math.round(value);
    }
    const minSubtotal = f.minSubtotal.trim() ? rupeesToPaise(f.minSubtotal) : 0;
    if (!Number.isFinite(minSubtotal) || minSubtotal < 0) return setError('Enter a valid minimum order value in rupees, or leave it blank.');
    let maxDiscount: number | undefined;
    if (f.type === 'percent' && f.maxDiscount.trim()) {
      maxDiscount = rupeesToPaise(f.maxDiscount);
      if (!Number.isFinite(maxDiscount) || maxDiscount < 1) return setError('Enter a valid maximum discount cap in rupees, or leave it blank.');
      maxDiscount = Math.round(maxDiscount);
    }
    let usageLimit: number | undefined;
    if (f.usageLimit.trim()) {
      usageLimit = Number(f.usageLimit);
      if (!Number.isInteger(usageLimit) || usageLimit < 1) return setError('Usage limit must be a whole number of at least 1, or leave it blank.');
    }
    let expiresAt: string | undefined;
    if (f.expiresAt) {
      const d = new Date(`${f.expiresAt}T23:59:59`);
      if (Number.isNaN(d.getTime())) return setError('Enter a valid expiry date, or leave it blank for no expiry.');
      expiresAt = d.toISOString();
    }

    save.mutate({
      code,
      ...(f.description.trim() ? { description: f.description.trim() } : {}),
      type: f.type,
      value,
      minSubtotal: Math.round(minSubtotal),
      ...(maxDiscount !== undefined ? { maxDiscount } : {}),
      ...(expiresAt ? { expiresAt } : {}),
      ...(usageLimit !== undefined ? { usageLimit } : {}),
      isActive: f.isActive,
    });
  };

  const previewValue = f.value.trim() ? f.value.trim() : '0';

  return (
    <Drawer open={open} onClose={onClose} title={f.id ? `Edit ${f.code || 'coupon'}` : 'New coupon'} subtitle="Discount rules applied at cart and checkout" width="max-w-2xl">
      <form onSubmit={submit} className="space-y-5" noValidate>
        {error && (
          <p className="rounded-xl border border-danger/25 bg-danger/[0.05] px-4 py-3 text-sm font-medium text-danger" role="alert">
            {error}
          </p>
        )}

        <div className="relative rounded-2xl border border-dashed border-royal/30 bg-royal/[0.03] p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-copper">Live preview</p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-mono text-base font-bold tracking-[0.06em] text-ink">{f.code.trim().toUpperCase() || 'YOURCODE'}</p>
              <p className="mt-0.5 truncate text-[11px] text-muted">{f.description.trim() || 'Discount code for ShopZone carts.'}</p>
            </div>
            <p className="font-display text-2xl font-extrabold leading-none text-royal">
              {f.type === 'percent' ? `${previewValue}%` : `₹${previewValue}`}
              <span className="ml-1 font-sans text-xs font-semibold text-ink/65">off</span>
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="coupon-code" className="label">Coupon code</label>
            <input
              id="coupon-code"
              className="input font-mono uppercase"
              value={f.code}
              onChange={(e) => setF((p) => ({ ...p, code: e.target.value.toUpperCase().replace(/\s+/g, '') }))}
              maxLength={40}
              placeholder="e.g. WELCOME10"
              autoComplete="off"
            />
            <p className="mt-1 text-[11px] text-muted">Shoppers type this at cart or checkout. 3–40 characters.</p>
          </div>
          <div>
            <label htmlFor="coupon-desc" className="label">Description <span className="font-normal text-muted">(optional)</span></label>
            <input id="coupon-desc" className="input" value={f.description} onChange={(e) => setF((p) => ({ ...p, description: e.target.value }))} maxLength={200} placeholder="Shown when the coupon is applied" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="coupon-type" className="label">Discount type</label>
            <select id="coupon-type" className="input" value={f.type} onChange={(e) => setF((p) => ({ ...p, type: e.target.value as 'percent' | 'fixed' }))}>
              <option value="percent">Percentage off</option>
              <option value="fixed">Flat amount off (₹)</option>
            </select>
          </div>
          <div>
            <label htmlFor="coupon-value" className="label">{f.type === 'percent' ? 'Percentage off (1–100)' : 'Flat discount (₹)'}</label>
            <div className="relative">
              {f.type === 'fixed' && <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">₹</span>}
              <input
                id="coupon-value"
                className={clsx('input', f.type === 'fixed' && 'pl-7')}
                inputMode={f.type === 'percent' ? 'numeric' : 'decimal'}
                value={f.value}
                onChange={(e) => setF((p) => ({ ...p, value: e.target.value }))}
                placeholder={f.type === 'percent' ? '10' : '500'}
              />
              {f.type === 'percent' && <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">%</span>}
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="coupon-min" className="label">Min. order value (₹)</label>
            <input id="coupon-min" className="input" inputMode="decimal" value={f.minSubtotal} onChange={(e) => setF((p) => ({ ...p, minSubtotal: e.target.value }))} placeholder="0" />
          </div>
          <div>
            <label htmlFor="coupon-max" className="label">Max discount (₹) {f.type === 'fixed' && <span className="font-normal text-muted">(n/a)</span>}</label>
            <input
              id="coupon-max"
              className="input"
              inputMode="decimal"
              value={f.maxDiscount}
              onChange={(e) => setF((p) => ({ ...p, maxDiscount: e.target.value }))}
              placeholder={f.type === 'percent' ? 'e.g. 300' : 'Not used'}
              disabled={f.type === 'fixed'}
            />
          </div>
          <div>
            <label htmlFor="coupon-usage" className="label">Total usage limit</label>
            <input id="coupon-usage" className="input" type="number" min={1} value={f.usageLimit} onChange={(e) => setF((p) => ({ ...p, usageLimit: e.target.value }))} placeholder="Unlimited" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="coupon-expiry" className="label">Expires at end of <span className="font-normal text-muted">(optional)</span></label>
            <input id="coupon-expiry" className="input" type="date" value={f.expiresAt} onChange={(e) => setF((p) => ({ ...p, expiresAt: e.target.value }))} />
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 self-end rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink has-[:checked]:border-royal/40 has-[:checked]:bg-royal/[0.03]">
            <input type="checkbox" className="h-4 w-4 rounded border-line accent-[#253268]" checked={f.isActive} onChange={(e) => setF((p) => ({ ...p, isActive: e.target.checked }))} />
            Coupon is active and can be redeemed
          </label>
        </div>

        <p className="rounded-xl bg-raised/70 px-4 py-3 text-[11px] leading-relaxed text-muted">
          Discounts apply to the item subtotal after product pricing and before shipping. Maximum discount caps percentage coupons; minimum order values are compared against the pre-discount subtotal. Usage limits count all placed orders that redeemed the code.
        </p>

        <div className="flex items-center justify-end gap-2.5 border-t border-line pt-4">
          <button type="button" className="btn-ghost" onClick={onClose} disabled={save.isPending}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={save.isPending}>
            {save.isPending && <Spinner className="h-4 w-4" />}
            {f.id ? 'Save changes' : 'Create coupon'}
          </button>
        </div>
      </form>
    </Drawer>
  );
}

export default function AdminCoupons() {
  const qc = useQueryClient();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<FormState | null>(null);
  const [busyId, setBusyId] = useState('');
  const [confirmId, setConfirmId] = useState('');
  const [filter, setFilter] = useState<CouponFilter>('all');
  const [search, setSearch] = useState('');

  const q = useQuery({ queryKey: ['admin-coupons'], queryFn: () => api<Coupon[]>('/admin/coupons') });

  const toggle = useMutation({
    mutationFn: (c: Coupon) => api<Coupon>(`/admin/coupons/${c._id}`, { method: 'PUT', body: toBody(c, { isActive: !c.isActive }) }),
    onSuccess: (c) => {
      toast.success(c.isActive ? `${c.code} enabled.` : `${c.code} disabled.`);
      void qc.invalidateQueries({ queryKey: ['admin-coupons'] });
    },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => setBusyId(''),
  });

  const del = useMutation({
    mutationFn: (id: string) => api(`/admin/coupons/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Coupon deleted.');
      void qc.invalidateQueries({ queryKey: ['admin-coupons'] });
    },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => {
      setBusyId('');
      setConfirmId('');
    },
  });

  const coupons = q.data ?? [];

  const counts = useMemo(() => {
    const base: Record<CouponFilter, number> = { all: coupons.length, active: 0, paused: 0, finished: 0 };
    for (const c of coupons) base[couponGroup(c)] += 1;
    return base;
  }, [coupons]);

  const stats = useMemo(() => {
    const now = Date.now();
    return {
      redemptions: coupons.reduce((n, c) => n + (c.usedCount || 0), 0),
      endingSoon: coupons.filter((c) => {
        if (!c.isActive || !c.expiresAt) return false;
        const ms = new Date(c.expiresAt).getTime() - now;
        return ms > 0 && ms <= 30 * 86_400_000;
      }).length,
    };
  }, [coupons]);

  const term = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      coupons.filter((c) => {
        if (filter !== 'all' && couponGroup(c) !== filter) return false;
        if (!term) return true;
        return c.code.toLowerCase().includes(term) || (c.description ?? '').toLowerCase().includes(term);
      }),
    [coupons, filter, term],
  );

  const openNew = () => {
    setEditing(blank());
    setDrawerOpen(true);
  };

  return (
    <div className="space-y-5">
      <Seo title="Admin Coupons | ShopZone" description="Manage ShopZone discount coupons." />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-copper">Promotions</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">Coupons</h1>
          <p className="mt-1 max-w-xl text-sm text-muted">
            Run percentage and flat discounts with order minimums, caps and usage limits.
          </p>
        </div>
        <button type="button" className="btn-primary btn-sm ml-auto" onClick={openNew}>
          <PlusIcon className="h-4 w-4" /> New coupon
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3.5 rounded-2xl border border-line bg-surface p-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-royal/[0.07] text-royal" aria-hidden="true">
            <TicketIcon className="h-5 w-5" />
          </span>
          <div>
            <p className="font-display text-2xl font-extrabold leading-none text-ink">{counts.active}</p>
            <p className="mt-1 text-xs font-medium text-ink/75">Active codes</p>
            <p className="text-[11px] text-muted">of {coupons.length} coupon{coupons.length === 1 ? '' : 's'}</p>
          </div>
        </div>
        <div className="flex items-center gap-3.5 rounded-2xl border border-line bg-surface p-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-copper/[0.09] text-copper" aria-hidden="true">
            <TagIcon className="h-5 w-5" />
          </span>
          <div>
            <p className="font-display text-2xl font-extrabold leading-none text-ink">{stats.redemptions.toLocaleString('en-IN')}</p>
            <p className="mt-1 text-xs font-medium text-ink/75">Total redemptions</p>
            <p className="text-[11px] text-muted">orders placed with a code</p>
          </div>
        </div>
        <div className="flex items-center gap-3.5 rounded-2xl border border-line bg-surface p-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-pine/[0.08] text-pine" aria-hidden="true">
            <ClockIcon className="h-5 w-5" />
          </span>
          <div>
            <p className="font-display text-2xl font-extrabold leading-none text-ink">{stats.endingSoon}</p>
            <p className="mt-1 text-xs font-medium text-ink/75">Ending in 30 days</p>
            <p className="text-[11px] text-muted">{stats.endingSoon ? 'active codes nearing expiry' : 'no upcoming expiries'}</p>
          </div>
        </div>
      </div>

      {coupons.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={clsx(
                  'inline-flex items-center rounded-xl border px-3 py-2 text-xs font-semibold transition-colors',
                  filter === f.id
                    ? 'border-royal bg-royal text-white shadow-sm'
                    : 'border-line bg-surface text-ink/70 hover:border-royal/40 hover:text-royal',
                )}
              >
                {f.label}
                <span
                  className={clsx(
                    'ml-2 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none',
                    filter === f.id ? 'bg-white/15 text-white' : 'bg-raised text-muted',
                  )}
                >
                  {counts[f.id]}
                </span>
              </button>
            ))}
          </div>
          <div className="relative lg:w-72">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <label htmlFor="coupon-search" className="sr-only">
              Search coupons
            </label>
            <input
              id="coupon-search"
              className="input h-10 pl-9"
              placeholder="Search code or description"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      )}

      {q.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-28" />
                <Skeleton className="h-6 w-11 rounded-full" />
              </div>
              <Skeleton className="mt-3 h-3 w-3/4" />
              <Skeleton className="mt-6 h-8 w-32" />
              <Skeleton className="mt-5 h-2 w-full rounded-full" />
              <Skeleton className="mt-4 h-3 w-1/2" />
            </div>
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState title="Could not load coupons" message={(q.error as Error)?.message} onRetry={() => void q.refetch()} />
      ) : coupons.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<TicketIcon className="h-8 w-8" />}
            title="No coupons yet"
            message="Create a discount code to run promotions at cart and checkout."
            action={
              <button type="button" className="btn-primary btn-sm" onClick={openNew}>
                New coupon
              </button>
            }
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<SearchIcon className="h-8 w-8" />}
            title="No coupons match"
            message="Try a different status tab or clear the search."
            action={
              <button
                type="button"
                className="btn-outline btn-sm"
                onClick={() => {
                  setFilter('all');
                  setSearch('');
                }}
              >
                Clear filters
              </button>
            }
          />
        </div>
      ) : (
        <Reveal key={filter} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" stagger={0.07}>
          {filtered.map((c) => (
            <CouponCard
              key={c._id}
              coupon={c}
              busy={busyId === c._id}
              confirming={confirmId === c._id}
              onToggle={() => {
                setBusyId(c._id);
                toggle.mutate(c);
              }}
              onEdit={() => {
                setEditing(toForm(c));
                setDrawerOpen(true);
              }}
              onAskDelete={() => setConfirmId(c._id)}
              onCancelDelete={() => setConfirmId('')}
              onConfirmDelete={() => {
                setBusyId(c._id);
                del.mutate(c._id);
              }}
            />
          ))}
        </Reveal>
      )}

      {drawerOpen && <CouponDrawer open={drawerOpen} initial={editing} onClose={() => setDrawerOpen(false)} />}
    </div>
  );
}

function CouponCard({
  coupon: c,
  busy,
  confirming,
  onToggle,
  onEdit,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  coupon: Coupon;
  busy: boolean;
  confirming: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  const st = couponStatus(c);
  const group = couponGroup(c);
  const accent = group === 'active' ? 'bg-royal' : group === 'paused' ? 'bg-ink/15' : 'bg-gold';
  const pctUsed = c.usageLimit ? Math.min(100, Math.round((c.usedCount / c.usageLimit) * 100)) : 0;
  const daysLeft = c.expiresAt ? Math.ceil((new Date(c.expiresAt).getTime() - Date.now()) / 86_400_000) : null;
  const endingSoon = c.isActive && daysLeft !== null && daysLeft >= 0 && daysLeft <= 14;

  return (
    <article
      data-coupon-card
      className={clsx(
        'relative rounded-2xl border border-line bg-surface shadow-card transition-shadow duration-300 hover:shadow-lift',
        !c.isActive && 'bg-surface/85',
      )}
    >
      <span className={clsx('absolute inset-y-0 left-0 w-1.5 rounded-l-2xl', accent)} aria-hidden="true" />

      <div className="flex items-start justify-between gap-3 pb-4 pl-6 pr-5 pt-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[17px] font-bold tracking-[0.06em] text-ink">{c.code}</span>
            <span className={clsx('badge', st.tone)}>{st.label}</span>
            {endingSoon && (
              <span className="badge bg-gold/15 text-[#7a5a12]">
                {daysLeft === 0 ? 'Ends today' : `${daysLeft}d left`}
              </span>
            )}
          </div>
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted">
            {c.description || 'Discount code for ShopZone carts.'}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={c.isActive}
          aria-label={`${c.isActive ? 'Disable' : 'Enable'} coupon ${c.code}`}
          title={c.isActive ? 'Disable coupon' : 'Enable coupon'}
          disabled={busy}
          onClick={onToggle}
          className={clsx(
            'relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition-colors disabled:opacity-50',
            c.isActive ? 'border-royal bg-royal' : 'border-line bg-raised',
          )}
        >
          <span
            className={clsx(
              'absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-white shadow transition-transform duration-200',
              c.isActive ? 'translate-x-[24px]' : 'translate-x-0.5',
            )}
            aria-hidden="true"
          />
        </button>
      </div>

      <div className="relative border-t border-dashed border-line">
        <span className="absolute -left-2 -top-2 z-10 h-4 w-4 rounded-full border border-line bg-bg" aria-hidden="true" />
        <span className="absolute -right-2 -top-2 z-10 h-4 w-4 rounded-full border border-line bg-bg" aria-hidden="true" />
      </div>

      <div className="px-5 pb-4 pl-6 pt-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="font-display text-[32px] font-extrabold leading-none tracking-tight text-royal">
              {c.type === 'percent' ? `${c.value}%` : formatINR(c.value)}
              <span className="ml-1.5 font-sans text-[13px] font-semibold text-ink/65">off</span>
            </p>
            <p className="mt-2 text-xs text-muted">
              {c.minSubtotal ? `On orders of ${formatINR(c.minSubtotal)}+` : 'No minimum order value'}
            </p>
          </div>
          {c.maxDiscount ? (
            <p className="rounded-lg bg-raised/70 px-2.5 py-1 text-[11px] font-medium text-ink/70">
              Cap {formatINR(c.maxDiscount)}
            </p>
          ) : null}
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold uppercase tracking-[0.14em] text-muted">Usage</span>
            <span className="tabular-nums text-ink/80">
              {c.usedCount} redeemed{c.usageLimit ? ` of ${c.usageLimit}` : ' · no cap'}
            </span>
          </div>
          {c.usageLimit ? (
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-raised">
              <div
                className={clsx('h-full rounded-full transition-[width] duration-500', pctUsed >= 100 ? 'bg-gold' : 'bg-royal')}
                style={{ width: `${pctUsed}%` }}
              />
            </div>
          ) : null}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-line/70 pt-3">
          <p className="flex items-center gap-1.5 text-[11px] text-muted">
            <ClockIcon className="h-3.5 w-3.5 shrink-0" />
            {c.expiresAt ? `Expires ${formatDate(c.expiresAt)}` : 'No expiry date'}
          </p>

          {confirming ? (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-danger">Delete?</span>
              <button
                type="button"
                disabled={busy}
                onClick={onConfirmDelete}
                className="rounded-lg bg-danger px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-danger/90 disabled:opacity-50"
              >
                {busy ? 'Deleting…' : 'Delete'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onCancelDelete}
                className="rounded-lg px-2 py-1 text-[11px] font-semibold text-muted transition-colors hover:bg-ink/[0.05] disabled:opacity-50"
              >
                Keep
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onEdit}
                aria-label={`Edit ${c.code}`}
                title="Edit"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-ink/70 transition-colors hover:bg-royal/[0.07] hover:text-royal"
              >
                <PencilIcon className="h-3.5 w-3.5" /> Edit
              </button>
              <button
                type="button"
                onClick={onAskDelete}
                disabled={busy}
                aria-label={`Delete ${c.code}`}
                title="Delete"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-40"
              >
                {busy ? <Spinner className="h-3.5 w-3.5" /> : <TrashIcon className="h-3.5 w-3.5" />}
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
