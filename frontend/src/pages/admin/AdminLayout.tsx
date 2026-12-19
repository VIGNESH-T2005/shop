import clsx from 'clsx';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BagIcon,
  ChartIcon,
  GridIcon,
  HomeIcon,
  LogOutIcon,
  PackageIcon,
  TicketIcon,
  UsersIcon,
} from '../../components/Icons';
import { Toasts } from '../../components/Toasts';
import { useAuth } from '../../store/auth';
import { useCart } from '../../store/cart';
import { useCheckout } from '../../store/checkout';
import { useWishlist } from '../../store/wishlist';
import { toast } from '../../store/ui';

const NAV = [
  { to: '/admin', label: 'Overview', icon: <ChartIcon className="h-[18px] w-[18px]" />, end: true, title: 'Overview', sub: 'Store performance at a glance' },
  { to: '/admin/orders', label: 'Orders', icon: <PackageIcon className="h-[18px] w-[18px]" />, title: 'Orders', sub: 'Manage fulfilment, cancellations and refunds' },
  { to: '/admin/products', label: 'Products', icon: <BagIcon className="h-[18px] w-[18px]" />, title: 'Products', sub: 'Catalogue, pricing, stock and variants' },
  { to: '/admin/categories', label: 'Categories', icon: <GridIcon className="h-[18px] w-[18px]" />, title: 'Categories', sub: 'Department structure and subcategories' },
  { to: '/admin/coupons', label: 'Coupons', icon: <TicketIcon className="h-[18px] w-[18px]" />, title: 'Coupons', sub: 'Discount codes and usage rules' },
  { to: '/admin/customers', label: 'Customers', icon: <UsersIcon className="h-[18px] w-[18px]" />, title: 'Customers', sub: 'Accounts, roles and order history' },
];

export default function AdminLayout() {
  const loc = useLocation();
  const nav = useNavigate();
  const user = useAuth((s) => s.user);
  const current = NAV.find((n) => (n.end ? loc.pathname === n.to : loc.pathname.startsWith(n.to))) ?? NAV[0];

  const signOut = async () => {
    await useAuth.getState().logout();
    useCart.getState().clear();
    useWishlist.getState().clear();
    useCheckout.getState().reset();
    toast.success('Signed out of the admin console.');
    nav('/');
  };

  const initials = (user?.name ?? 'A')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <div className="min-h-screen bg-bg lg:grid lg:grid-cols-[256px_minmax(0,1fr)]">
      <a
        href="#admin-main"
        className="sr-only-focusable fixed left-4 top-4 z-[100] rounded-full bg-maroon px-4 py-2 text-sm font-semibold text-white shadow-lift"
      >
        Skip to admin content
      </a>

      {/* Sidebar */}
      <aside className="relative overflow-hidden bg-forest text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <div className="relative flex items-center justify-between gap-3 px-5 pb-4 pt-5 lg:block lg:px-6 lg:pb-6 lg:pt-7">
          <NavLink to="/admin" className="inline-flex items-center gap-2.5" aria-label="ShopZone admin home">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white font-display text-lg font-extrabold text-maroon">S</span>
            <span>
              <span className="block font-display text-xl font-extrabold leading-none tracking-tight">ShopZone</span>
              <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.2em] text-[#F3C36B]">Admin console</span>
            </span>
          </NavLink>
          <NavLink to="/" className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/85 transition-colors hover:bg-white/20 lg:mt-6 lg:flex lg:w-fit">
            <HomeIcon className="h-3.5 w-3.5" /> View store
          </NavLink>
        </div>

        {/* Mobile nav */}
        <nav aria-label="Admin sections" className="no-scrollbar relative flex gap-1.5 overflow-x-auto px-4 pb-4 lg:hidden">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                clsx(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors',
                  isActive ? 'bg-white text-forest' : 'bg-white/10 text-white/80 hover:bg-white/20',
                )
              }
            >
              {n.icon}
              {n.label}
            </NavLink>
          ))}
        </nav>

        {/* Desktop nav */}
        <nav aria-label="Admin sections" className="relative hidden flex-1 px-4 lg:block">
          <ul className="space-y-1">
            {NAV.map((n) => (
              <li key={n.to}>
                <NavLink
                  to={n.to}
                  end={n.end}
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors',
                      isActive ? 'bg-white text-forest shadow-sm' : 'text-white/75 hover:bg-white/10 hover:text-white',
                    )
                  }
                >
                  {n.icon}
                  {n.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="relative hidden border-t border-white/10 p-4 lg:block">
          <div className="flex items-center gap-2.5 rounded-xl bg-white/[0.07] p-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F3C36B] font-display text-xs font-extrabold text-forest" aria-hidden="true">
              {initials || 'A'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">{user?.name}</p>
              <p className="truncate text-[11px] text-white/55">{user?.email}</p>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOutIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#F3C36B]">Admin · {current.label}</p>
              <h1 className="mt-0.5 truncate font-display text-xl font-extrabold tracking-tight text-ink sm:text-2xl">{current.title}</h1>
              <p className="hidden text-xs text-muted sm:block">{current.sub}</p>
            </div>
            <div className="flex items-center gap-2">
              <NavLink to="/" className="btn-outline btn-sm">
                <HomeIcon className="h-4 w-4" /> Storefront
              </NavLink>
              <button type="button" onClick={() => void signOut()} className="btn-ghost btn-sm lg:hidden" aria-label="Sign out">
                <LogOutIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        <main id="admin-main" className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>

      <Toasts />
    </div>
  );
}
