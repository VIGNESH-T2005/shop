import { useMutation } from '@tanstack/react-query';
import clsx from 'clsx';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AddressForm } from '../components/AddressForm';
import {
  AlertIcon,
  CheckIcon,
  HeartIcon,
  LockIcon,
  LogOutIcon,
  MapPinIcon,
  PackageIcon,
  PencilIcon,
  PlusIcon,
  ShieldIcon,
  TrashIcon,
  TruckIcon,
  UserIcon,
} from '../components/Icons';
import { Input } from '../components/Field';
import { Seo } from '../components/Seo';
import { Spinner } from '../components/StateViews';
import { useSignOut } from '../hooks/useSignOut';
import { api } from '../lib/api';
import { formatDate } from '../lib/format';
import { useAuth } from '../store/auth';
import { toast } from '../store/ui';
import type { Address, User } from '../types';

type Tab = 'profile' | 'addresses' | 'security';

const TABS: { id: Tab; label: string; icon: React.ReactNode; hint: string }[] = [
  { id: 'profile', label: 'Profile', icon: <UserIcon className="h-4 w-4" />, hint: 'Name and email' },
  { id: 'addresses', label: 'Addresses', icon: <MapPinIcon className="h-4 w-4" />, hint: 'Delivery locations' },
  { id: 'security', label: 'Security', icon: <LockIcon className="h-4 w-4" />, hint: 'Password and sessions' },
];

/* --------------------------------- Profile -------------------------------- */

function ProfileSection({ user }: { user: User }) {
  const setUser = useAuth((s) => s.setUser);
  const [name, setName] = useState(user.name);
  const [error, setError] = useState('');
  const dirty = name.trim() !== user.name;

  const save = useMutation({
    mutationFn: () => api<{ user: User }>('/account/profile', { method: 'PATCH', body: { name: name.trim() } }),
    onSuccess: (r) => {
      setUser({ ...user, ...r.user, addresses: r.user.addresses ?? user.addresses });
      setName(r.user.name);
      toast.success('Profile updated.');
    },
    onError: (e) => setError((e as Error).message || 'Could not update your profile.'),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Enter your full name (at least 2 characters).');
      return;
    }
    setError('');
    save.mutate();
  };

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="card p-5 sm:p-6" noValidate>
        <h2 className="font-display text-lg font-bold text-ink">Personal details</h2>
        <p className="mt-1 text-sm text-muted">This is how we address you in emails and order updates.</p>
        <div className="mt-5 grid gap-4 sm:max-w-md">
          <Input
            label="Full name"
            autoComplete="name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError('');
            }}
            error={error}
            maxLength={100}
          />
          <div>
            <label htmlFor="account-email" className="label">
              Email address
            </label>
            <div className="relative">
              <input id="account-email" className="input bg-raised/60 pr-24" value={user.email} readOnly aria-readonly="true" />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2">
                {user.emailVerified ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-ok/10 px-2 py-0.5 text-[10px] font-semibold text-ok">
                    <CheckIcon className="h-3 w-3" /> Verified
                  </span>
                ) : (
                  <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-semibold text-[#8a6100]">Unverified</span>
                )}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted">Your email is used for sign-in and order confirmations and cannot be changed here.</p>
          </div>
        </div>
        <div className="mt-5 flex items-center gap-3">
          <button type="submit" className="btn-primary" disabled={!dirty || save.isPending}>
            {save.isPending && <Spinner className="h-4 w-4" />}
            Save changes
          </button>
          {dirty && !save.isPending && (
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => {
                setName(user.name);
                setError('');
              }}
            >
              Discard
            </button>
          )}
        </div>
      </form>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link to="/orders" className="card group flex items-start gap-4 p-5 transition-shadow hover:shadow-card">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-maroon/[0.07] text-maroon">
            <PackageIcon className="h-5 w-5" />
          </span>
          <span>
            <span className="block font-display text-base font-bold text-ink group-hover:text-maroon">My orders</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-muted">Track deliveries, download invoices and reorder favourites.</span>
          </span>
        </Link>
        <Link to="/wishlist" className="card group flex items-start gap-4 p-5 transition-shadow hover:shadow-card">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-saffron/[0.1] text-saffron">
            <HeartIcon className="h-5 w-5" />
          </span>
          <span>
            <span className="block font-display text-base font-bold text-ink group-hover:text-maroon">Your wishlist</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-muted">Everything you&apos;ve saved for later, synced to your account.</span>
          </span>
        </Link>
      </div>
    </div>
  );
}

/* -------------------------------- Addresses ------------------------------- */

function AddressesSection({ user }: { user: User }) {
  const setUser = useAuth((s) => s.setUser);
  const [mode, setMode] = useState<{ kind: 'add' } | { kind: 'edit'; address: Address } | null>(null);
  const [busyId, setBusyId] = useState('');
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  const applyAddresses = (addresses: Address[]) => setUser({ ...user, addresses });

  const save = async (address: Address) => {
    setSaving(true);
    setServerError('');
    try {
      let res: { addresses: Address[] };
      if (mode?.kind === 'edit' && mode.address._id) {
        res = await api<{ addresses: Address[] }>(`/account/addresses/${mode.address._id}`, { method: 'PUT', body: address });
        toast.success('Address updated.');
      } else {
        res = await api<{ addresses: Address[] }>('/account/addresses', { method: 'POST', body: address });
        toast.success('Address saved.');
      }
      applyAddresses(res.addresses);
      setMode(null);
    } catch (e) {
      setServerError((e as Error).message || 'Could not save the address. Please check the details and try again.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm('Remove this saved address? Your past orders keep their delivery details.')) return;
    setBusyId(id);
    try {
      const res = await api<{ addresses: Address[] }>(`/account/addresses/${id}`, { method: 'DELETE' });
      applyAddresses(res.addresses);
      toast.success('Address removed.');
    } catch (e) {
      toast.error((e as Error).message || 'Could not remove that address.');
    } finally {
      setBusyId('');
    }
  };

  const makeDefault = async (address: Address) => {
    if (!address._id) return;
    setBusyId(address._id);
    try {
      const res = await api<{ addresses: Address[] }>(`/account/addresses/${address._id}`, { method: 'PUT', body: { isDefault: true } });
      applyAddresses(res.addresses);
      toast.success('Default address updated.');
    } catch (e) {
      toast.error((e as Error).message || 'Could not update the default address.');
    } finally {
      setBusyId('');
    }
  };

  const addresses = user.addresses ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-ink">Saved addresses</h2>
          <p className="mt-1 text-sm text-muted">Save up to 10 Indian addresses for a faster checkout.</p>
        </div>
        {!mode && addresses.length > 0 && addresses.length < 10 && (
          <button type="button" className="btn-primary btn-sm" onClick={() => { setMode({ kind: 'add' }); setServerError(''); }}>
            <PlusIcon className="h-4 w-4" /> Add new address
          </button>
        )}
      </div>

      {mode && (
        <div className="card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold text-ink">{mode.kind === 'edit' ? 'Edit address' : 'Add a new address'}</h3>
            <button type="button" onClick={() => { setMode(null); setServerError(''); }} className="text-xs font-semibold text-muted hover:text-maroon">
              Close
            </button>
          </div>
          <AddressForm
            initial={mode.kind === 'edit' ? mode.address : { fullName: user.name, phone: '' }}
            onSubmit={save}
            onCancel={() => { setMode(null); setServerError(''); }}
            submitLabel={mode.kind === 'edit' ? 'Update address' : 'Save address'}
            busy={saving}
            serverError={serverError}
          />
        </div>
      )}

      {addresses.length === 0 && !mode ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-12 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-maroon/[0.06] text-maroon">
            <MapPinIcon className="h-6 w-6" />
          </span>
          <h3 className="mt-4 font-display text-lg font-bold text-ink">No saved addresses yet</h3>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted">Add a delivery address now to breeze through checkout next time.</p>
          <button type="button" className="btn-primary mt-5" onClick={() => { setMode({ kind: 'add' }); setServerError(''); }}>
            <PlusIcon className="h-4 w-4" /> Add your first address
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {addresses.map((a) => {
            const busy = busyId === a._id;
            return (
              <article
                key={a._id}
                className={clsx(
                  'relative flex flex-col rounded-2xl border bg-surface p-5 transition-shadow',
                  a.isDefault ? 'border-maroon/35 shadow-sm ring-1 ring-maroon/10' : 'border-line',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 font-display text-base font-bold text-ink">
                      {a.label ? a.label : a.fullName}
                    </span>
                    {a.isDefault && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-ok/10 px-2 py-0.5 text-[10px] font-semibold text-ok">
                        <CheckIcon className="h-3 w-3" /> Default
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-2.5 text-sm leading-relaxed">
                  {a.label && <p className="font-semibold text-ink">{a.fullName}</p>}
                  <p className="text-muted">
                    {a.line1}
                    {a.line2 ? `, ${a.line2}` : ''}
                  </p>
                  <p className="text-muted">
                    {a.city}, {a.state} — {a.postalCode}
                  </p>
                  <p className="text-muted">India · +91 {a.phone}</p>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line/70 pt-3.5 text-xs">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 font-semibold text-maroon underline-offset-4 hover:underline disabled:opacity-50"
                    onClick={() => { setMode({ kind: 'edit', address: a }); setServerError(''); }}
                    disabled={busy}
                  >
                    <PencilIcon className="h-3.5 w-3.5" /> Edit
                  </button>
                  {!a.isDefault && (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 font-medium text-muted underline-offset-4 hover:text-maroon hover:underline disabled:opacity-50"
                      onClick={() => void makeDefault(a)}
                      disabled={busy}
                    >
                      {busy ? <Spinner className="h-3.5 w-3.5" /> : null} Make default
                    </button>
                  )}
                  <button
                    type="button"
                    className="ml-auto inline-flex items-center gap-1 font-medium text-muted underline-offset-4 hover:text-danger hover:underline disabled:opacity-50"
                    onClick={() => a._id && void remove(a._id)}
                    disabled={busy}
                  >
                    <TrashIcon className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* -------------------------------- Security -------------------------------- */

function SecuritySection({ user }: { user: User }) {
  const signOut = useSignOut();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ current?: string; next?: string; confirm?: string; root?: string }>({});
  const [resending, setResending] = useState(false);

  const m = useMutation({
    mutationFn: () =>
      api('/account/password', {
        method: 'POST',
        body: { ...(user.hasPassword ? { currentPassword: current } : {}), newPassword: next },
      }),
    onSuccess: () => {
      setCurrent('');
      setNext('');
      setConfirm('');
      setErrors({});
      toast.success('Password updated. Other devices were signed out.');
      void useAuth.getState().refreshUser().catch(() => undefined);
    },
    onError: (e) => setErrors({ root: (e as Error).message || 'Could not update your password.' }),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found: typeof errors = {};
    if (user.hasPassword && !current) found.current = 'Enter your current password.';
    if (next.length < 8) found.next = 'Use at least 8 characters.';
    else if (!/[A-Za-z]/.test(next) || !/\d/.test(next)) found.next = 'Include at least one letter and one number.';
    if (confirm !== next) found.confirm = 'Passwords do not match.';
    setErrors(found);
    if (Object.keys(found).length) return;
    m.mutate();
  };

  const resend = async () => {
    setResending(true);
    try {
      await api('/auth/resend-verification', { method: 'POST' });
      toast.success('A fresh verification link has been sent.');
    } catch (e) {
      toast.error((e as Error).message || 'Could not send the verification email.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="card p-5 sm:p-6" noValidate>
        <h2 className="font-display text-lg font-bold text-ink">{user.hasPassword ? 'Change password' : 'Add a password'}</h2>
        <p className="mt-1 text-sm text-muted">
          {user.hasPassword
            ? 'Choose a strong password you do not use elsewhere. Other devices will be signed out for safety.'
            : 'You signed up with Google. Add a password to also sign in with your email address.'}
        </p>
        <div className="mt-5 grid max-w-md gap-4">
          {user.hasPassword && (
            <Input
              label="Current password"
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => { setCurrent(e.target.value); if (errors.current) setErrors((p) => ({ ...p, current: undefined })); }}
              error={errors.current}
            />
          )}
          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            hint="8+ characters with at least one letter and one number"
            value={next}
            onChange={(e) => { setNext(e.target.value); if (errors.next) setErrors((p) => ({ ...p, next: undefined })); }}
            error={errors.next}
          />
          <Input
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => { setConfirm(e.target.value); if (errors.confirm) setErrors((p) => ({ ...p, confirm: undefined })); }}
            error={errors.confirm}
          />
          {errors.root && (
            <p className="rounded-xl border border-danger/25 bg-danger/[0.05] px-3.5 py-3 text-sm text-danger" role="alert">
              {errors.root}
            </p>
          )}
        </div>
        <button type="submit" className="btn-primary mt-5" disabled={m.isPending}>
          {m.isPending && <Spinner className="h-4 w-4" />}
          {user.hasPassword ? 'Update password' : 'Add password'}
        </button>
      </form>

      <div className="card p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold text-ink">Email verification</h2>
        {user.emailVerified ? (
          <p className="mt-2 flex items-center gap-2 text-sm text-ok">
            <CheckIcon className="h-4 w-4" /> Your email <span className="font-medium">{user.email}</span> is verified.
          </p>
        ) : (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-start gap-2 text-sm text-muted">
              <AlertIcon className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
              Your email is not verified yet. Verify it to secure your account and receive order updates.
            </p>
            <button type="button" className="btn-outline btn-sm" onClick={() => void resend()} disabled={resending}>
              {resending && <Spinner className="h-3.5 w-3.5" />}
              Resend verification email
            </button>
          </div>
        )}
      </div>

      <div className="card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-maroon/[0.07] text-maroon">
            <LogOutIcon className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-ink">Sign out</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Sign out of this device. Your saved cart and wishlist stay with your account.
            </p>
          </div>
        </div>
        <button type="button" className="btn-danger btn-sm" onClick={() => void signOut()}>
          <LogOutIcon className="h-4 w-4" /> Sign out
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------- Page ---------------------------------- */

export default function Account() {
  const user = useAuth((s) => s.user);
  const [tab, setTab] = useState<Tab>('profile');
  const [resending, setResending] = useState(false);

  if (!user) return null;

  const initials = user.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const resend = async () => {
    setResending(true);
    try {
      await api('/auth/resend-verification', { method: 'POST' });
      toast.success('Verification email sent.');
    } catch (e) {
      toast.error((e as Error).message || 'Could not send the verification email.');
    } finally {
      setResending(false);
    }
  };

  return (
    <>
      <Seo title="My Account | ShopZone" description="Manage your ShopZone profile, delivery addresses and account security." />

      <div className="border-b border-line bg-raised/70">
        <div className="container-x py-7 sm:py-9">
          <div className="flex flex-wrap items-center gap-4 sm:gap-5">
            <span
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-maroon font-display text-xl font-extrabold text-white shadow-sm sm:h-[72px] sm:w-[72px] sm:text-2xl"
              aria-hidden="true"
            >
              {initials || 'SZ'}
            </span>
            <div className="min-w-0">
              <p className="eyebrow mb-1">My account</p>
              <h1 className="truncate font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Hi, {user.name.split(' ')[0]}</h1>
              <p className="mt-1 text-sm text-muted">
                {user.email}
                {user.createdAt ? ` · Member since ${formatDate(user.createdAt)}` : ''}
              </p>
            </div>
            {user.role === 'admin' && (
              <Link to="/admin" className="btn-outline btn-sm ml-auto shrink-0">
                <ShieldIcon className="h-4 w-4" /> Admin dashboard
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="container-x py-8">
        {!user.emailVerified && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold/30 bg-gold/[0.08] px-4 py-3.5 text-sm text-[#7a5600]" role="status">
            <p className="flex items-start gap-2.5">
              <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
              Please verify your email address to secure your account and receive order updates.
            </p>
            <button type="button" onClick={() => void resend()} disabled={resending} className="btn-outline btn-sm shrink-0 !border-gold/40 !text-[#7a5600]">
              {resending && <Spinner className="h-3.5 w-3.5" />}
              Resend verification email
            </button>
          </div>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-8">
          <nav aria-label="Account sections" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:sticky lg:top-[140px] lg:mx-0 lg:flex-col lg:px-0">
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'flex shrink-0 items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors lg:w-full',
                    active ? 'bg-maroon text-white shadow-sm' : 'bg-surface text-ink hover:bg-raised lg:border lg:border-line',
                  )}
                >
                  <span className={clsx('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', active ? 'bg-white/15' : 'bg-raised text-maroon')}>{t.icon}</span>
                  <span className="min-w-0">
                    <span className="block whitespace-nowrap text-sm font-semibold">{t.label}</span>
                    <span className={clsx('hidden text-[11px] lg:block', active ? 'text-white/70' : 'text-muted')}>{t.hint}</span>
                  </span>
                </button>
              );
            })}

            <div className="hidden lg:mt-4 lg:block lg:rounded-2xl lg:border lg:border-line lg:bg-surface lg:p-4">
              <p className="flex items-center gap-2 text-xs font-semibold text-ink">
                <TruckIcon className="h-4 w-4 text-saffron" /> Need help with an order?
              </p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                See delivery timelines and return options in our{' '}
                <Link to="/info/shipping" className="link">
                  shipping guide
                </Link>
                .
              </p>
            </div>
          </nav>

          <div className="min-w-0">
            {tab === 'profile' && <ProfileSection user={user} />}
            {tab === 'addresses' && <AddressesSection user={user} />}
            {tab === 'security' && <SecuritySection user={user} />}
          </div>
        </div>
      </div>
    </>
  );
}
