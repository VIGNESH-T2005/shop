import { useState, type FormEvent } from 'react';
import { NEWSLETTER_PHOTO } from '../lib/editorial';
import { ArrowRightIcon, CheckIcon } from './Icons';
import { ProductImage } from './ProductImage';

export function Newsletter() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
      setError('Enter a valid email address, like name@example.com.');
      return;
    }
    setError('');
    try {
      localStorage.setItem('sz-newsletter', value);
    } catch {
      /* storage unavailable: still show confirmation in this session */
    }
    setDone(true);
  };

  return (
    <section className="container-x mt-16 sm:mt-24" aria-labelledby="newsletter-title">
      <div className="overflow-hidden rounded-[2rem] bg-forest text-[#FFF8ED] shadow-lift">
        <div className="grid lg:grid-cols-[1.05fr_0.95fr]">
          <div className="px-6 py-10 sm:px-10 sm:py-12 lg:px-14 lg:py-14">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F3C36B]">The weekly edit</p>
            <h2 id="newsletter-title" className="mt-2 max-w-lg font-serif text-3xl leading-tight sm:text-[34px]">
              Festive edits, new arrivals and member coupons
            </h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[#FFF8ED]/75">
              One thoughtful email a week with seasonal picks, restocks and subscriber-only coupon codes. No clutter,
              unsubscribe anytime.
            </p>

            <div className="mt-7 max-w-md">
              {done ? (
                <div className="flex items-start gap-3 rounded-2xl border border-[#FFF8ED]/20 bg-[#FFF8ED]/10 p-4" role="status">
                  <span
                    className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F3C36B] text-forest"
                    aria-hidden="true"
                  >
                    <CheckIcon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-display text-base font-semibold">You&apos;re on the list</p>
                    <p className="mt-0.5 text-sm text-[#FFF8ED]/75">We&apos;ll send the next edit to {email.trim()}.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setDone(false);
                        setEmail('');
                      }}
                      className="mt-2 text-xs font-semibold text-[#F3C36B] underline-offset-4 hover:underline"
                    >
                      Use a different email
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={submit} noValidate>
                  <label htmlFor="newsletter-email" className="mb-1.5 block text-[13px] font-medium text-[#FFF8ED]/85">
                    Email address
                  </label>
                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <input
                      id="newsletter-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? 'newsletter-error' : undefined}
                      className="h-11 w-full flex-1 rounded-full border border-[#FFF8ED]/25 bg-[#FFF8ED]/10 px-4 text-sm text-white placeholder:text-[#FFF8ED]/45 focus:border-[#F3C36B] focus:outline-none focus:ring-2 focus:ring-[#F3C36B]/30"
                    />
                    <button type="submit" className="btn-accent h-11 shrink-0 px-6">
                      Subscribe <ArrowRightIcon className="h-4 w-4" />
                    </button>
                  </div>
                  {error && (
                    <p id="newsletter-error" className="mt-2 text-xs font-medium text-[#FFD0A8]" role="alert">
                      {error}
                    </p>
                  )}
                  <p className="mt-2.5 text-[11px] text-[#FFF8ED]/55">
                    Demo storefront: sign-ups are stored on this device only and no marketing email is sent.
                  </p>
                </form>
              )}
            </div>
          </div>

          <div className="relative order-first min-h-[190px] sm:min-h-[220px] lg:order-last lg:min-h-[420px]">
            <ProductImage
              src={NEWSLETTER_PHOTO}
              alt="Wrapped gifts tied with ribbon"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <span
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-forest via-forest/25 to-transparent lg:bg-gradient-to-r lg:from-forest lg:via-forest/25 lg:to-transparent"
              aria-hidden="true"
            />
            <p className="absolute bottom-4 right-4 rounded-full bg-ink/55 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/90">
              Gifting, wrapped
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
