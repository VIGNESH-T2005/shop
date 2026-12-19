import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AnnouncementBar } from './AnnouncementBar';
import { Footer } from './Footer';
import { Navbar } from './Navbar';
import { Toasts } from './Toasts';

function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname, search]);
  return null;
}

export function Layout() {
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <a
        href="#main"
        className="sr-only-focusable fixed left-4 top-4 z-[100] rounded-full bg-maroon px-4 py-2 text-sm font-semibold text-white shadow-lift"
      >
        Skip to main content
      </a>
      <ScrollToTop />
      <AnnouncementBar />
      <Navbar />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <Toasts />
    </div>
  );
}

/** Layout for auth, checkout-confirmation and admin screens: just the shell and toasts, no store header/footer. */
export function BareLayout() {
  return (
    <div className="min-h-screen bg-bg">
      <Outlet />
      <Toasts />
    </div>
  );
}
