import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { FALLBACK_CATEGORIES } from '../lib/catalog';
import type { Category } from '../types';
import { ArrowRightIcon, ShieldIcon } from './Icons';
import { Logo } from './Logo';

export function Footer() {
  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api<Category[]>('/categories'),
    staleTime: 5 * 60_000,
  });
  const cats: { slug: string; name: string }[] = categories?.length ? categories : FALLBACK_CATEGORIES;
  const half = Math.ceil(cats.length / 2);

  return (
    <footer className="no-print mt-20 bg-pine text-[#FBF6EC]">
      <div className="container-x py-12 sm:py-16">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.1fr]">
          <div>
            <Logo light />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-[#FBF6EC]/70">
              Everything you love, one place. Everyday essentials, trending styles and thoughtful products from across
              India, delivered to your door.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {['UPI', 'Cards', 'Cash on Delivery'].map((m) => (
                <span
                  key={m}
                  className="rounded-full border border-[#FBF6EC]/20 px-3 py-1 text-[11px] font-medium text-[#FBF6EC]/80"
                >
                  {m}
                </span>
              ))}
            </div>
            <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-[#FBF6EC]/60">
              <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#EDCB8B]" />
              ShopZone is a demonstration storefront. Payments marked as demo are simulated, and product data is
              illustrative.
            </p>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold uppercase tracking-[0.14em] text-[#EDCB8B]">Shop</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#FBF6EC]/75">
              <li>
                <FooterLink to="/shop">Shop All</FooterLink>
              </li>
              {cats.slice(0, half).map((c) => (
                <li key={c.slug}>
                  <FooterLink to={`/category/${c.slug}`}>{c.name}</FooterLink>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold uppercase tracking-[0.14em] text-[#EDCB8B]">
              Collections
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#FBF6EC]/75">
              {cats.slice(half).map((c) => (
                <li key={c.slug}>
                  <FooterLink to={`/category/${c.slug}`}>{c.name}</FooterLink>
                </li>
              ))}
              <li>
                <FooterLink to="/shop?sort=discount">Today&apos;s Deals</FooterLink>
              </li>
              <li>
                <FooterLink to="/shop?maxPrice=999">Under ₹999</FooterLink>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold uppercase tracking-[0.14em] text-[#EDCB8B]">
              Help &amp; info
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#FBF6EC]/75">
              <li>
                <FooterLink to="/orders">Track your order</FooterLink>
              </li>
              <li>
                <FooterLink to="/wishlist">Your wishlist</FooterLink>
              </li>
              <li>
                <FooterLink to="/info/shipping">Shipping &amp; delivery</FooterLink>
              </li>
              <li>
                <FooterLink to="/info/returns">Returns &amp; refunds</FooterLink>
              </li>
              <li>
                <FooterLink to="/info/about">About ShopZone</FooterLink>
              </li>
              <li>
                <FooterLink to="/info/privacy">Privacy &amp; terms</FooterLink>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-[#FBF6EC]/15 pt-6 text-xs text-[#FBF6EC]/60 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} ShopZone. Prices in INR, inclusive of GST.</p>
          <Link
            to="/shop"
            className="inline-flex items-center gap-1.5 font-medium text-[#EDCB8B] transition-colors hover:text-white"
          >
            Start shopping <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </footer>
  );
}

function FooterLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link to={to} className="transition-colors hover:text-white">
      {children}
    </Link>
  );
}
