import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { Input } from '../components/Field';
import { GoogleButton } from '../components/GoogleButton';
import { CheckIcon, LockIcon, ReturnIcon, ShieldIcon, TruckIcon } from '../components/Icons';
import { Logo } from '../components/Logo';
import { ProductImage } from '../components/ProductImage';
import { Seo } from '../components/Seo';
import { Spinner } from '../components/StateViews';
import { ApiError, api } from '../lib/api';
import { AUTH_PHOTO } from '../lib/editorial';
import { useAuth } from '../store/auth';
import { toast } from '../store/ui';
import type { User } from '../types';

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
const newPassword = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(72, 'Use at most 72 characters')
  .regex(/[A-Za-z]/, 'Include at least one letter')
  .regex(/\d/, 'Include at least one number');

export type AuthMode = 'login' | 'register' | 'forgot' | 'reset' | 'verify';

/** Only allow same-origin relative redirects, never protocol-relative or absolute URLs. */
function safeNext(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/';
  if (raw.startsWith('/login') || raw.startsWith('/register')) return '/';
  return raw;
}

const useNext = () => {
  const [sp] = useSearchParams();
  const loc = useLocation();
  const fromState = (loc.state as { from?: string } | null)?.from;
  return safeNext(sp.get('next') ?? fromState);
};

/* ------------------------------- Shared shell ------------------------------- */

function AuthShell({ title, sub, children }: { title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-bg lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      {/* Editorial brand panel (desktop only) */}
      <aside
        className="relative hidden overflow-hidden bg-ink text-white lg:flex lg:flex-col lg:justify-between lg:p-10 xl:p-14"
        aria-hidden="true"
      >
        <ProductImage
          src={AUTH_PHOTO}
          alt=""
          priority
          className="absolute inset-0 h-full w-full object-cover object-[center_18%]"
        />
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/70 via-maroon/35 to-ink/95" />

        <span className="relative w-fit">
          <Logo light />
        </span>

        <div className="relative max-w-md">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F3C36B]">
            Everything you love. One place.
          </p>
          <p className="mt-4 font-serif text-4xl leading-[1.14] text-white xl:text-[42px]">
            Thoughtful picks, delivered across India.
          </p>
          <ul className="mt-9 space-y-4 text-sm text-white/90">
            {[
              { icon: <TruckIcon className="h-[18px] w-[18px]" />, text: 'Free standard delivery on orders of ₹999+' },
              { icon: <ReturnIcon className="h-[18px] w-[18px]" />, text: 'Easy 7-day returns on eligible products' },
              { icon: <ShieldIcon className="h-[18px] w-[18px]" />, text: 'UPI, cards and Cash on Delivery across India' },
            ].map((item) => (
              <li key={item.text} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/25 bg-ink/35 text-[#F3C36B]">
                  {item.icon}
                </span>
                <span className="pt-1.5">{item.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-white/70">ShopZone · Made for shoppers across India</p>
      </aside>

      {/* Form column */}
      <main className="flex flex-col px-4 py-6 sm:px-8 sm:py-10">
        <div className="flex items-center justify-between">
          <span className="lg:hidden">
            <Logo />
          </span>
          <Link to="/" className="ml-auto text-xs font-semibold text-muted underline-offset-4 hover:text-maroon hover:underline">
            ← Back to store
          </Link>
        </div>

        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10">
          <p className="eyebrow mb-2">ShopZone account</p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-[34px]">{title}</h1>
          {sub && <div className="mt-2 text-sm text-muted">{sub}</div>}
          <div className="mt-7">{children}</div>
        </div>

        <p className="mx-auto w-full max-w-[420px] text-center text-[11px] leading-relaxed text-muted">
          By continuing you agree to ShopZone&apos;s demo terms. We never sell your personal details.
        </p>
      </main>
    </div>
  );
}

const Divider = () => (
  <div className="my-5 flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-muted" aria-hidden="true">
    <span className="h-px flex-1 bg-line" />
    or continue with email
    <span className="h-px flex-1 bg-line" />
  </div>
);

/* --------------------------------- Sign in --------------------------------- */

function SignIn({ register: isRegister }: { register?: boolean }) {
  const nav = useNavigate();
  const to = useNext();
  const setUser = useAuth((s) => s.setUser);
  const search = to !== '/' ? `?next=${encodeURIComponent(to)}` : '';
  const [sp] = useSearchParams();
  const verified = sp.get('verified') === '1';
  const resetDone = sp.get('reset') === '1';

  const schema = isRegister
    ? z.object({ name: z.string().trim().min(2, 'Enter your full name').max(100), email, password: newPassword })
    : z.object({ email, password: z.string().min(1, 'Enter your password').max(200) });
  type Values = { name?: string; email: string; password: string };
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema as any) });

  const m = useMutation({
    mutationFn: (v: Values) => api<{ user: User }>(isRegister ? '/auth/register' : '/auth/login', { method: 'POST', body: v }),
    onSuccess: (r) => {
      setUser(r.user);
      if (isRegister) toast.success('Welcome to ShopZone — your account is ready.');
      else toast.success(`Welcome back${r.user.name ? `, ${r.user.name.split(' ')[0]}` : ''}.`);
      nav(to, { replace: true });
    },
    onError: (e) => {
      if (e instanceof ApiError && e.details?.length) {
        e.details.forEach((d) => {
          const field = d.path as keyof Values;
          if (field === 'name' || field === 'email' || field === 'password') setError(field, { message: d.message });
        });
        if (e.details.every((d) => !['name', 'email', 'password'].includes(d.path))) setError('root' as any, { message: e.message });
      } else {
        setError('root' as any, { message: (e as Error).message || 'Something went wrong. Please try again.' });
      }
    },
  });
  const rootErr = (errors as any).root?.message as string | undefined;

  return (
    <AuthShell
      title={isRegister ? 'Create your account' : 'Welcome back'}
      sub={
        isRegister ? (
          <>
            Already have an account?{' '}
            <Link to={`/login${search}`} className="link">
              Sign in
            </Link>
          </>
        ) : (
          <>
            New to ShopZone?{' '}
            <Link to={`/register${search}`} className="link">
              Create an account
            </Link>
          </>
        )
      }
    >
      {verified && !isRegister && (
        <p className="mb-4 flex items-start gap-2 rounded-xl border border-ok/25 bg-ok/[0.06] px-3.5 py-3 text-sm text-ok" role="status">
          <CheckIcon className="mt-0.5 h-4 w-4 shrink-0" /> Email verified. Sign in to continue.
        </p>
      )}
      {resetDone && !isRegister && (
        <p className="mb-4 flex items-start gap-2 rounded-xl border border-ok/25 bg-ok/[0.06] px-3.5 py-3 text-sm text-ok" role="status">
          <CheckIcon className="mt-0.5 h-4 w-4 shrink-0" /> Password updated. Sign in with your new password.
        </p>
      )}

      <GoogleButton redirectTo={to} text={isRegister ? 'signup_with' : 'signin_with'} />
      <Divider />

      <form onSubmit={handleSubmit((v) => m.mutate(v))} className="space-y-4" noValidate>
        {isRegister && (
          <Input label="Full name" autoComplete="name" placeholder="e.g. Ananya Iyer" error={errors.name?.message} {...register('name')} />
        )}
        <Input label="Email address" type="email" autoComplete="email" placeholder="you@example.com" error={errors.email?.message} {...register('email')} />
        <div>
          <Input
            label="Password"
            type="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            placeholder={isRegister ? 'At least 8 characters' : 'Enter your password'}
            hint={isRegister ? '8+ characters with at least one letter and one number' : undefined}
            error={errors.password?.message}
            {...register('password')}
          />
          {!isRegister && (
            <div className="mt-2 text-right">
              <Link to={`/forgot-password${search}`} className="text-xs font-medium text-muted underline-offset-4 hover:text-maroon hover:underline">
                Forgot password?
              </Link>
            </div>
          )}
        </div>

        {rootErr && (
          <p role="alert" className="rounded-xl border border-danger/25 bg-danger/[0.05] px-3.5 py-3 text-sm text-danger">
            {rootErr}
          </p>
        )}

        <button type="submit" className="btn-primary btn-lg w-full" disabled={m.isPending}>
          {m.isPending && <Spinner className="h-4 w-4" />}
          {m.isPending ? (isRegister ? 'Creating account…' : 'Signing in…') : isRegister ? 'Create account' : 'Sign in'}
        </button>

        {isRegister && (
          <p className="text-center text-[11px] leading-relaxed text-muted">
            <LockIcon className="mr-1 inline h-3.5 w-3.5 text-maroon" />
            We use secure, http-only cookies to keep your session safe.
          </p>
        )}
      </form>
    </AuthShell>
  );
}

/* ------------------------------ Forgot password ----------------------------- */

function Forgot() {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<{ email: string }>({ resolver: zodResolver(z.object({ email })) });
  const m = useMutation({
    mutationFn: (v: { email: string }) => api('/auth/forgot-password', { method: 'POST', body: v }),
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <AuthShell
      title="Reset your password"
      sub="Enter the email linked to your account and we'll send you a reset link that works for one hour."
    >
      {m.isSuccess ? (
        <div className="space-y-4" role="status">
          <p className="rounded-xl border border-ok/25 bg-ok/[0.06] px-4 py-3 text-sm leading-relaxed text-ok">
            If an account exists for that email, a password reset link is on its way. Check your inbox and spam folder.
          </p>
          <p className="text-sm text-muted">
            If the email does not arrive within a few minutes, check your spam folder or try again.
          </p>
          <Link to="/login" className="btn-primary w-full">
            Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit((v) => m.mutate(v))} className="space-y-4" noValidate>
          <Input label="Email address" type="email" autoComplete="email" placeholder="you@example.com" error={errors.email?.message} {...register('email')} />
          <button type="submit" className="btn-primary btn-lg w-full" disabled={m.isPending}>
            {m.isPending && <Spinner className="h-4 w-4" />}
            {m.isPending ? 'Sending…' : 'Send reset link'}
          </button>
          <p className="text-center text-sm">
            <Link to="/login" className="text-muted underline-offset-4 hover:text-maroon hover:underline">
              ← Back to sign in
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}

/* ------------------------------ Reset password ------------------------------ */

function Reset() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const token = sp.get('token') ?? '';
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<{ password: string; confirm: string }>({
    resolver: zodResolver(
      z
        .object({ password: newPassword, confirm: z.string().min(1, 'Re-enter your new password') })
        .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' }),
    ),
  });
  const m = useMutation({
    mutationFn: (v: { password: string; confirm: string }) => api('/auth/reset-password', { method: 'POST', body: { token, password: v.password } }),
    onSuccess: () => {
      toast.success('Password updated. Please sign in.');
      nav('/login?reset=1', { replace: true });
    },
  });

  if (!token) {
    return (
      <AuthShell title="This link is incomplete" sub="The password reset link is missing its token or was copied incorrectly.">
        <Link to="/forgot-password" className="btn-primary btn-lg w-full">
          Request a new reset link
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password" sub="Pick something strong you haven't used before. Other devices will be signed out.">
      <form onSubmit={handleSubmit((v) => m.mutate(v))} className="space-y-4" noValidate>
        <Input
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="8+ characters with at least one letter and one number"
          error={errors.password?.message}
          {...register('password')}
        />
        <Input label="Confirm new password" type="password" autoComplete="new-password" error={errors.confirm?.message} {...register('confirm')} />
        {m.isError && (
          <p role="alert" className="rounded-xl border border-danger/25 bg-danger/[0.05] px-3.5 py-3 text-sm text-danger">
            {(m.error as Error).message || 'Could not reset your password. The link may have expired.'}
          </p>
        )}
        <button type="submit" className="btn-primary btn-lg w-full" disabled={m.isPending}>
          {m.isPending && <Spinner className="h-4 w-4" />}
          {m.isPending ? 'Saving…' : 'Update password'}
        </button>
        <p className="text-center text-sm">
          <Link to="/forgot-password" className="text-muted underline-offset-4 hover:text-maroon hover:underline">
            Request a new link
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

/* ------------------------------ Verify email ------------------------------ */

function Verify() {
  const [sp] = useSearchParams();
  const token = sp.get('token') ?? '';
  const user = useAuth((s) => s.user);
  const fired = useRef(false);
  const m = useMutation({
    mutationFn: () => api('/auth/verify-email', { method: 'POST', body: { token } }),
    onSuccess: () => {
      void useAuth.getState().bootstrap();
    },
  });
  const resend = useMutation({
    mutationFn: () => api('/auth/resend-verification', { method: 'POST' }),
    onSuccess: () => toast.success('A fresh verification link has been sent.'),
    onError: (e) => toast.error((e as Error).message),
  });

  useEffect(() => {
    if (token && !fired.current) {
      fired.current = true;
      m.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const title = m.isSuccess ? 'Email verified' : m.isError ? 'Link not valid' : !token ? 'Link incomplete' : 'Verifying your email…';

  return (
    <AuthShell
      title={title}
      sub={
        m.isSuccess
          ? "You're all set — your email address is confirmed and your account is secured."
          : m.isError
            ? 'This verification link has expired or has already been used.'
            : !token
              ? 'This verification link is missing its token.'
              : 'Hang tight while we confirm your email address.'
      }
    >
      {!token ? (
        <Link to="/login" className="btn-primary btn-lg w-full">
          Go to sign in
        </Link>
      ) : m.isPending ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface px-6 py-10" role="status" aria-live="polite">
          <Spinner className="h-7 w-7 text-maroon" />
          <p className="text-sm text-muted">Confirming your email…</p>
        </div>
      ) : m.isSuccess ? (
        <div className="space-y-3">
          <div className="flex items-center gap-3 rounded-xl border border-ok/25 bg-ok/[0.06] px-4 py-3 text-sm font-medium text-ok" role="status">
            <CheckIcon className="h-5 w-5 shrink-0" /> Your email is verified.
          </div>
          <Link to={user ? '/account' : '/login?verified=1'} className="btn-primary btn-lg w-full">
            {user ? 'Go to my account' : 'Sign in to continue'}
          </Link>
          <Link to="/shop" className="btn-outline w-full">
            Start shopping
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          <p role="alert" className="rounded-xl border border-danger/25 bg-danger/[0.05] px-4 py-3 text-sm text-danger">
            {(m.error as Error)?.message || 'We could not verify this link. It may have expired.'}
          </p>
          {user ? (
            <button type="button" onClick={() => resend.mutate()} className="btn-primary btn-lg w-full" disabled={resend.isPending}>
              {resend.isPending && <Spinner className="h-4 w-4" />}
              Send a new verification link
            </button>
          ) : (
            <Link to="/login" className="btn-primary btn-lg w-full">
              Sign in to request a new link
            </Link>
          )}
        </div>
      )}
    </AuthShell>
  );
}

/* --------------------------------- Router --------------------------------- */

export default function AuthPages({ mode }: { mode: AuthMode }) {
  const user = useAuth((s) => s.user);
  const nav = useNavigate();
  const to = useNext();
  const titles: Record<AuthMode, string> = {
    login: 'Sign in',
    register: 'Create account',
    forgot: 'Reset password',
    reset: 'Choose a new password',
    verify: 'Verify email',
  };

  useEffect(() => {
    if (user && (mode === 'login' || mode === 'register')) nav(to, { replace: true });
  }, [user, mode, nav, to]);

  return (
    <>
      <Seo
        title={`${titles[mode]} | ShopZone`}
        description="Sign in or create your ShopZone account to track orders, save addresses and check out faster."
      />
      {mode === 'login' && <SignIn />}
      {mode === 'register' && <SignIn register />}
      {mode === 'forgot' && <Forgot />}
      {mode === 'reset' && <Reset />}
      {mode === 'verify' && <Verify />}
    </>
  );
}
