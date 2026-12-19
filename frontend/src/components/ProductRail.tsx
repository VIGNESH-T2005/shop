import { useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import { prefersReducedMotion } from '../lib/format';
import type { Product } from '../types';
import { ArrowRightIcon, ChevronLeftIcon, ChevronRightIcon } from './Icons';
import { ProductCard } from './ProductCard';
import { Reveal } from './Reveal';
import { RailSkeleton, Skeleton } from './Skeleton';

export function ProductRail({
  title,
  subtitle,
  eyebrow,
  products,
  viewAllTo,
  viewAllLabel = 'View all',
  loading = false,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  products?: Product[];
  viewAllTo?: string;
  viewAllLabel?: string;
  loading?: boolean;
}) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(260, el.clientWidth * 0.7), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  if (loading) {
    return (
      <section className="container-x mt-12 sm:mt-16" aria-busy="true">
        <div className="mb-5 flex items-end justify-between">
          <div className="space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-8 w-56" />
          </div>
          <Skeleton className="h-8 w-24 rounded-full" />
        </div>
        <RailSkeleton />
      </section>
    );
  }
  if (!products?.length) return null;

  return (
    <Reveal className="container-x mt-12 sm:mt-16">
      <section aria-labelledby={id}>
        <div className="mb-5 flex items-end justify-between gap-4">
          <div className="min-w-0">
            {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
            <h2 id={id} className="section-title">
              {title}
            </h2>
            {subtitle && <p className="mt-1.5 max-w-xl text-sm text-muted">{subtitle}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={() => scroll(-1)}
                aria-label={`Scroll ${title} left`}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-ink/70 transition-colors hover:border-royal/40 hover:text-royal"
              >
                <ChevronLeftIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scroll(1)}
                aria-label={`Scroll ${title} right`}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-ink/70 transition-colors hover:border-royal/40 hover:text-royal"
              >
                <ChevronRightIcon className="h-4 w-4" />
              </button>
            </div>
            {viewAllTo && (
              <Link to={viewAllTo} className="btn-ghost btn-sm -mr-2 text-royal">
                {viewAllLabel} <ArrowRightIcon className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
        <div ref={ref} className="rail">
          {products.map((p) => (
            <ProductCard key={p._id} product={p} />
          ))}
        </div>
      </section>
    </Reveal>
  );
}
