import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { HeartIcon, UserIcon } from '../components/Icons';
import { ProductCard } from '../components/ProductCard';
import { Seo } from '../components/Seo';
import { ProductGridSkeleton } from '../components/Skeleton';
import { EmptyState, ErrorState } from '../components/StateViews';
import { fetchProductsByIds } from '../lib/catalog';
import { useAuth } from '../store/auth';
import { useWishlist } from '../store/wishlist';
import type { Product } from '../types';

export default function Wishlist() {
  const ids = useWishlist((s) => s.ids);
  const user = useAuth((s) => s.user);

  const q = useQuery({
    queryKey: ['products-by-ids', 'wishlist', ids.join(',')],
    queryFn: () => fetchProductsByIds(ids),
    enabled: ids.length > 0,
    staleTime: 30_000,
  });

  const products = useMemo(() => {
    if (!q.data) return [];
    const map = new Map(q.data.map((p) => [p._id, p]));
    return ids.map((id) => map.get(id)).filter((p): p is Product => Boolean(p));
  }, [q.data, ids]);

  return (
    <>
      <Seo title="Your Wishlist | ShopZone" description="Products you have saved on ShopZone." />
      <div className="border-b border-line bg-raised/70">
        <div className="container-x py-7 sm:py-9">
          <p className="eyebrow mb-1.5">Saved for later</p>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Your wishlist</h1>
            {ids.length > 0 && (
              <p className="text-sm text-muted">
                {ids.length} saved item{ids.length === 1 ? '' : 's'}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="container-x py-8">
        {!user && ids.length > 0 && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 sm:px-5">
            <p className="flex items-center gap-2.5 text-sm text-muted">
              <UserIcon className="h-4 w-4 shrink-0 text-maroon" />
              You&apos;re browsing as a guest — sign in to keep this wishlist saved across your devices.
            </p>
            <Link to="/login?next=%2Fwishlist" className="btn-outline btn-sm shrink-0">
              Sign in
            </Link>
          </div>
        )}

        {ids.length === 0 ? (
          <EmptyState
            icon={<HeartIcon className="h-8 w-8" />}
            title="Nothing saved yet"
            message="Tap the heart on any product to keep it here for later. Your wishlist stays with you when you sign in."
            action={
              <Link to="/shop" className="btn-primary">
                Discover products
              </Link>
            }
          />
        ) : q.isLoading ? (
          <ProductGridSkeleton count={Math.min(8, ids.length)} />
        ) : q.isError ? (
          <ErrorState title="Could not load your wishlist" message={(q.error as Error).message} onRetry={() => void q.refetch()} />
        ) : products.length === 0 ? (
          <EmptyState
            icon={<HeartIcon className="h-8 w-8" />}
            title="Saved items are no longer available"
            message="The products you saved have been removed from the catalogue. Explore new arrivals instead."
            action={
              <Link to="/shop?sort=newest" className="btn-primary">
                Browse new arrivals
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {products.map((p) => (
              <ProductCard key={p._id} product={p} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
