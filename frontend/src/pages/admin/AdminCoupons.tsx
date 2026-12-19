import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useEffect, useState, type FormEvent } from 'react';
import { Drawer } from '../../components/Drawer';
import { PencilIcon, PlusIcon, TicketIcon, TrashIcon } from '../../components/Icons';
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
  if (c.usageLimit !== undefined && c.usedCount >= c.usageLimit) return { label: 'Limit reached', tone: 'bg-gold/15 text-[#8a6100]' };
  return { label: 'Active', tone: 'bg-ok/10 text-ok' };
}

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

  return (
    <Drawer open={open} onClose={onClose} title={f.id ? `Edit ${f.code || 'coupon'}` : 'New coupon'} subtitle="Discount rules applied at cart and checkout" width="max-w-2xl">
      <form onSubmit={submit} className="space-y-5" noValidate>
        {error && (
          <p className="rounded-xl border border-danger/25 bg-danger/[0.05] px-4 py-3 text-sm font-medium text-danger" role="alert">
            {error}
          </p>
        )}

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
          <label className="flex cursor-pointer items-center gap-2.5 self-end rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink has-[:checked]:border-maroon/40 has-[:checked]:bg-maroon/[0.03]">
            <input type="checkbox" className="h-4 w-4 rounded border-line accent-[#7B1835]" checked={f.isActive} onChange={(e) => setF((p) => ({ ...p, isActive: e.target.checked }))} />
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
    onSettled: () => setBusyId(''),
  });

  const coupons = q.data ?? [];

  return (
    <div className="space-y-5">
      <Seo title="Admin Coupons | ShopZone" description="Manage ShopZone discount coupons." />

      <div className="card flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <p className="text-xs text-muted">
          {coupons.length} coupon{coupons.length === 1 ? '' : 's'} ·{' '}
          {coupons.filter((c) => couponStatus(c).label === 'Active').length} currently active
        </p>
        <button
          type="button"
          className="btn-primary btn-sm ml-auto"
          onClick={() => {
            setEditing(blank());
            setDrawerOpen(true);
          }}
        >
          <PlusIcon className="h-4 w-4" /> New coupon
        </button>
      </div>

      {q.isLoading ? (
        <div className="card space-y-3 p-5">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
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
              <button type="button" className="btn-primary btn-sm" onClick={() => { setEditing(blank()); setDrawerOpen(true); }}>
                New coupon
              </button>
            }
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left">
              <caption className="sr-only">Coupons</caption>
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-3">Code</th>
                  <th className="px-3 py-3">Discount</th>
                  <th className="px-3 py-3">Min. order</th>
                  <th className="px-3 py-3">Max cap</th>
                  <th className="px-3 py-3">Used</th>
                  <th className="px-3 py-3">Expires</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => {
                  const st = couponStatus(c);
                  const busy = busyId === c._id;
                  return (
                    <tr key={c._id} className="transition-colors hover:bg-raised/40">
                      <td className="table-cell px-5">
                        <p className="font-mono text-[13px] font-bold tracking-wide text-maroon">{c.code}</p>
                        {c.description && <p className="mt-0.5 max-w-[220px] truncate text-[11px] text-muted">{c.description}</p>}
                      </td>
                      <td className="table-cell px-3 text-[13px] font-semibold text-ink">{c.type === 'percent' ? `${c.value}% off` : `${formatINR(c.value)} off`}</td>
                      <td className="table-cell px-3 text-[12.5px] tabular-nums text-ink/80">{c.minSubtotal ? formatINR(c.minSubtotal) : '—'}</td>
                      <td className="table-cell px-3 text-[12.5px] tabular-nums text-ink/80">{c.maxDiscount ? formatINR(c.maxDiscount) : '—'}</td>
                      <td className="table-cell px-3 text-[12.5px] tabular-nums text-ink/80">
                        {c.usedCount}
                        {c.usageLimit ? ` / ${c.usageLimit}` : ''}
                      </td>
                      <td className="table-cell px-3 whitespace-nowrap text-[12.5px] text-ink/80">{c.expiresAt ? formatDate(c.expiresAt) : 'Never'}</td>
                      <td className="table-cell px-3">
                        <span className={clsx('badge', st.tone)}>{st.label}</span>
                      </td>
                      <td className="table-cell px-5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-muted transition-colors hover:bg-ink/[0.05] hover:text-ink disabled:opacity-40"
                            disabled={busy}
                            onClick={() => {
                              setBusyId(c._id);
                              toggle.mutate(c);
                            }}
                          >
                            {c.isActive ? 'Disable' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-maroon/10 hover:text-maroon"
                            onClick={() => {
                              setEditing(toForm(c));
                              setDrawerOpen(true);
                            }}
                            aria-label={`Edit ${c.code}`}
                            title="Edit"
                          >
                            <PencilIcon className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-40"
                            disabled={busy}
                            onClick={() => {
                              if (window.confirm(`Delete coupon ${c.code}? Customers will no longer be able to redeem it.`)) {
                                setBusyId(c._id);
                                del.mutate(c._id);
                              }
                            }}
                            aria-label={`Delete ${c.code}`}
                            title="Delete"
                          >
                            {busy ? <Spinner className="h-3.5 w-3.5" /> : <TrashIcon className="h-4 w-4" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {drawerOpen && <CouponDrawer open={drawerOpen} initial={editing} onClose={() => setDrawerOpen(false)} />}
    </div>
  );
}
