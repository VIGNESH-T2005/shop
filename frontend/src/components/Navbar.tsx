import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { useSignOut } from '../hooks/useSignOut';
import { api } from '../lib/api';
import { FALLBACK_CATEGORIES } from '../lib/catalog';
import { useAuth } from '../store/auth';
import { useCart } from '../store/cart';
import { useWishlist } from '../store/wishlist';
import type { Category } from '../types';
import {
  BagIcon,
  ChartIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  HeartIcon,
  LogOutIcon,
  MenuIcon,
  PackageIcon,
  ReturnIcon,
  SearchIcon,
  TruckIcon,
  UserIcon,
} from './Icons';
import { Logo } from './Logo';
import { SearchBar } from './SearchBar';

export function Navbar() {
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const cartCount = useCart((s) => s.items.reduce((n, i) => n + i.qty, 0));
  const wishCount = useWishlist((s) => s.ids.length);
  const signOut = useSignOut();

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api<Category[]>('/categories'),
    staleTime: 5 * 60_000,
  });
  const cats: { slug: string; name: string }[] = categories?.length ? categories : FALLBACK_CATEGORIES;

  useEffect(() => {
    setDrawerOpen(false);
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const initial = user?.name?.trim()?.charAt(0)?.toUpperCase() || 'U';

  return (
    <>
      <header className="no-print sticky top-0 z-40 border-b border-line bg-bg/95 backdrop-blur">
        <div className="container-x">
          <div className="flex h-16 items-center gap-3 lg:h-[70px] lg:gap-6">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              className="-ml-1.5 flex h-10 w-10 items-center justify-center rounded-full text-ink transition-colors hover:bg-ink/5 lg:hidden"
            >
              <MenuIcon className="h-[22px] w-[22px]" />
            </button>

            <Logo />

            <div className="hidden min-w-0 flex-1 lg:block">
              <SearchBar className="mx-auto max-w-2xl" />
            </div>

            <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
              <Link
                to="/wishlist"
                aria-label={`Wishlist, ${wishCount} item${wishCount === 1 ? '' : 's'}`}
                className="relative flex h-10 w-10 items-center justify-center rounded-full text-ink transition-colors hover:bg-ink/5 hover:text-maroon"
              >
                <HeartIcon className="h-[21px] w-[21px]" />
                {wishCount > 0 && (
                  <span className="absolute right-0.5 top-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-maroon px-1 text-[10px] font-bold leading-none text-white">
                    {wishCount > 99 ? '99+' : wishCount}
                  </span>
                )}
              </Link>

              <Link
                to="/cart"
                aria-label={`Shopping cart, ${cartCount} item${cartCount === 1 ? '' : 's'}`}
                className="relative flex h-10 w-10 items-center justify-center rounded-full text-ink transition-colors hover:bg-ink/5 hover:text-maroon"
              >
                <BagIcon className="h-[21px] w-[21px]" />
                {cartCount > 0 && (
                  <span className="absolute right-0 top-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-saffron px-1 text-[10px] font-bold leading-none text-white">
                    {cartCount > 99 ? '99+' : cartCount}
                  </span>
                )}
              </Link>

              {user ? (
                <div ref={menuRef} className="relative ml-1">
                  <button
                    type="button"
                    onClick={() => setMenuOpen((v) => !v)}
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    className="flex h-10 items-center gap-2 rounded-full pl-1 pr-1.5 text-ink transition-colors hover:bg-ink/5 sm:pr-2.5"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-maroon/10 font-display text-sm font-bold text-maroon" aria-hidden="true">
                      {initial}
                    </span>
                    <span className="hidden max-w-[88px] truncate text-sm font-medium xl:block">{user.name.split(' ')[0]}</span>
                    <ChevronDownIcon className={clsx('hidden h-4 w-4 text-muted transition-transform sm:block', menuOpen && 'rotate-180')} />
                    <span className="sr-only">Account menu for {user.name}</span>
                  </button>

                  {menuOpen && (
                    <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-line bg-surface shadow-lift animate-fade-up">
                      <div className="border-b border-line bg-raised/60 px-4 py-3">
                        <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                        <p className="truncate text-xs text-muted">{user.email}</p>
                      </div>
                      <div className="p-1.5">
                        <MenuLink to="/account" icon={<UserIcon className="h-4 w-4" />} label="My account" />
                        <MenuLink to="/orders" icon={<PackageIcon className="h-4 w-4" />} label="My orders" />
                        <MenuLink to="/wishlist" icon={<HeartIcon className="h-4 w-4" />} label="Wishlist" />
                        {user.role === 'admin' && <MenuLink to="/admin" icon={<ChartIcon className="h-4 w-4" />} label="Admin panel" />}
                      </div>
                      <div className="border-t border-line p-1.5">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            void signOut();
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-danger transition-colors hover:bg-danger/[0.06]"
                        >
                          <LogOutIcon className="h-4 w-4" /> Sign out
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <Link
                    to="/login"
                    aria-label="Sign in"
                    className="ml-1 flex h-10 w-10 items-center justify-center rounded-full text-ink transition-colors hover:bg-ink/5 hover:text-maroon sm:hidden"
                  >
                    <UserIcon className="h-[21px] w-[21px]" />
                  </Link>
                  <Link to="/login" className="btn-outline btn-sm ml-2 hidden sm:inline-flex">
                    <UserIcon className="h-4 w-4" /> Sign in
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="pb-3 lg:hidden">
            <SearchBar />
          </div>

          <nav aria-label="Shop categories" className="hidden h-11 items-center gap-1 border-t border-line/70 lg:flex">
            <Link to="/shop" className="mr-1 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold text-ink transition-colors hover:bg-maroon/[0.06] hover:text-maroon">
              Shop All
            </Link>
            {cats.map((c) => (
              <Link
                key={c.slug}
                to={`/category/${c.slug}`}
                className="whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-medium text-ink/80 transition-colors hover:bg-maroon/[0.06] hover:text-maroon"
              >
                {c.name}
              </Link>
            ))}
            <div className="ml-auto flex items-center gap-4 text-xs font-medium text-muted">
              <Link to="/shop?sort=discount" className="flex items-center gap-1.5 text-saffron transition-colors hover:text-maroon">
                <TruckIcon className="h-4 w-4" /> Today&apos;s Deals
              </Link>
              <Link to="/orders" className="flex items-center gap-1.5 transition-colors hover:text-maroon">
                <ReturnIcon className="h-4 w-4" /> Track Order
              </Link>
            </div>
          </nav>
        </div>
      </header>

      <MobileDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} categories={cats} />
    </>
  );
}

function MenuLink({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <Link role="menuitem" to={to} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-raised">
      <span className="text-muted">{icon}</span>
      {label}
    </Link>
  );
}

function MobileDrawer({ open, onClose, categories }: { open: boolean; onClose: () => void; categories: { slug: string; name: string }[] }) {
  const { user } = useAuth();
  const signOut = useSignOut();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => closeRef.current?.focus(), 30);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      clearTimeout(t);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="no-print fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Site menu">
      <div className="absolute inset-0 bg-ink/50 animate-fade-in" onClick={onClose} aria-hidden="true" />
      <div className="absolute inset-y-0 left-0 flex w-[86%] max-w-sm flex-col bg-surface shadow-lift animate-slide-in-left">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <Logo onClick={onClose} />
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink transition-colors hover:bg-ink/5"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {user ? (
            <div className="mb-4 flex items-center gap-3 rounded-2xl border border-line bg-raised/60 p-3.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-maroon/10 font-display text-base font-bold text-maroon" aria-hidden="true">
                {user.name.trim().charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">Hello, {user.name.split(' ')[0]}</p>
                <p className="truncate text-xs text-muted">{user.email}</p>
              </div>
            </div>
          ) : (
            <div className="mb-4 grid grid-cols-2 gap-2.5">
              <Link to="/login" onClick={onClose} className="btn-primary">
                Sign in
              </Link>
              <Link to="/register" onClick={onClose} className="btn-outline">
                Create account
              </Link>
            </div>
          )}

          <DrawerSection title="Shop">
            <DrawerLink to="/shop" onClose={onClose} icon={<SearchIcon className="h-4 w-4" />}>
              Shop All
            </DrawerLink>
            <DrawerLink to="/shop?sort=newest" onClose={onClose}>
              New Arrivals
            </DrawerLink>
            <DrawerLink to="/shop?sort=popular" onClose={onClose}>
              Best Sellers
            </DrawerLink>
            <DrawerLink to="/shop?sort=discount" onClose={onClose}>
              Today&apos;s Deals
            </DrawerLink>
            <DrawerLink to="/shop?maxPrice=999" onClose={onClose}>
              Under ₹999
            </DrawerLink>
          </DrawerSection>

          <DrawerSection title="Categories">
            {categories.map((c) => (
              <DrawerLink key={c.slug} to={`/category/${c.slug}`} onClose={onClose}>
                <span className="flex w-full items-center justify-between">
                  {c.name}
                  <ChevronRightIcon className="h-4 w-4 text-muted" />
                </span>
              </DrawerLink>
            ))}
          </DrawerSection>

          <DrawerSection title="Your account">
            <DrawerLink to="/account" onClose={onClose} icon={<UserIcon className="h-4 w-4" />}>
              My account
            </DrawerLink>
            <DrawerLink to="/orders" onClose={onClose} icon={<PackageIcon className="h-4 w-4" />}>
              My orders
            </DrawerLink>
            <DrawerLink to="/wishlist" onClose={onClose} icon={<HeartIcon className="h-4 w-4" />}>
              Wishlist
            </DrawerLink>
            {user?.role === 'admin' && (
              <DrawerLink to="/admin" onClose={onClose} icon={<ChartIcon className="h-4 w-4" />}>
                Admin panel
              </DrawerLink>
            )}
            <DrawerLink to="/info/shipping" onClose={onClose} icon={<TruckIcon className="h-4 w-4" />}>
              Shipping &amp; delivery
            </DrawerLink>
            <DrawerLink to="/info/returns" onClose={onClose} icon={<ReturnIcon className="h-4 w-4" />}>
              Returns &amp; refunds
            </DrawerLink>
          </DrawerSection>
        </div>

        {user && (
          <div className="border-t border-line p-4">
            <button
              type="button"
              onClick={() => {
                onClose();
                void signOut();
              }}
              className="btn-danger w-full"
            >
              <LogOutIcon className="h-4 w-4" /> Sign out
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

function DrawerSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-4">
      <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{title}</p>
      <div className="divide-y divide-line/60">{children}</div>
    </div>
  );
}

function DrawerLink({
  to,
  onClose,
  icon,
  children,
}: {
  to: string;
  onClose: () => void;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Link to={to} onClick={onClose} className="flex items-center gap-2.5 px-2 py-2.5 text-sm font-medium text-ink transition-colors hover:text-maroon">
      {icon && <span className="text-muted">{icon}</span>}
      {children}
    </Link>
  );
}
