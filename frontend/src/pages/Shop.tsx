import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, GridIcon, SearchIcon, SlidersIcon } from '../components/Icons';
import { ProductCard } from '../components/ProductCard';
import { Seo } from '../components/Seo';
import { ProductGridSkeleton, Skeleton } from '../components/Skeleton';
import { EmptyState, ErrorState, Spinner } from '../components/StateViews';
import { api, apiList, qs } from '../lib/api';
import type { Category, Facets, Meta, Product } from '../types';

const SORT_OPTIONS = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'popular', label: 'Popularity' },
  { value: 'newest', label: 'Newest first' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'rating', label: 'Customer rating' },
  { value: 'discount', label: 'Discount' },
];
const PAGE_SIZE = 12;
const DISCOUNT_OPTIONS = [10, 25, 40, 50];
const RATING_OPTIONS = [4, 3];

interface Filters {
  q: string;
  category: string;
  subcategory: string;
  brands: string[];
  minPrice: string;
  maxPrice: string;
  rating: string;
  discount: string;
  inStock: boolean;
  sort: string;
  page: number;
}

export default function Shop() {
  const params = useParams();
  const routeCategory = params.slug ?? '';
  const [searchParams, setSearchParams] = useSearchParams();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const filters: Filters = useMemo(
    () => ({
      q: searchParams.get('q') ?? '',
      category: routeCategory || (searchParams.get('category') ?? ''),
      subcategory: searchParams.get('subcategory') ?? '',
      brands: (searchParams.get('brand') ?? '').split(',').filter(Boolean),
      minPrice: searchParams.get('minPrice') ?? '',
      maxPrice: searchParams.get('maxPrice') ?? '',
      rating: searchParams.get('rating') ?? '',
      discount: searchParams.get('discount') ?? '',
      inStock: searchParams.get('inStock') === 'true',
      sort: searchParams.get('sort') ?? (searchParams.get('q') ? 'relevance' : 'newest'),
      page: Math.max(1, Number(searchParams.get('page')) || 1),
    }),
    [searchParams, routeCategory],
  );

  const update = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === '') next.delete(k);
      else next.set(k, v);
    }
    if (!('page' in patch)) next.delete('page');
    setSearchParams(next);
  };
  const clearAll = () => {
    const next = new URLSearchParams();
    if (routeCategory) {
      // keep the category from the route; nothing else
    }
    if (filters.q) next.set('q', filters.q); // keep search term; clear everything else
    setSearchParams(next);
  };

  const minPaise = filters.minPrice && Number.isFinite(Number(filters.minPrice)) ? Math.round(Number(filters.minPrice) * 100) : undefined;
  const maxPaise = filters.maxPrice && Number.isFinite(Number(filters.maxPrice)) ? Math.round(Number(filters.maxPrice) * 100) : undefined;

  const apiParams = {
    q: filters.q || undefined,
    category: filters.category || undefined,
    subcategory: filters.subcategory || undefined,
    brand: filters.brands.length ? filters.brands.join(',') : undefined,
    minPrice: minPaise,
    maxPrice: maxPaise,
    rating: filters.rating || undefined,
    discount: filters.discount || undefined,
    inStock: filters.inStock ? 'true' : undefined,
    sort: filters.sort,
    page: filters.page,
    limit: PAGE_SIZE,
  };

  const productsQuery = useQuery({
    queryKey: ['products', apiParams],
    queryFn: () => apiList<Product>(`/products${qs(apiParams)}`),
    placeholderData: (prev) => prev,
  });

  const facetsQuery = useQuery({
    queryKey: ['facets', filters.category, filters.subcategory],
    queryFn: () => api<Facets>(`/products/facets${qs({ category: filters.category || undefined, subcategory: filters.subcategory || undefined })}`),
    staleTime: 60_000,
  });

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api<Category[]>('/categories'),
    staleTime: 5 * 60_000,
  });
  const currentCategory = categories?.find((c) => c.slug === filters.category);

  const isSearch = Boolean(filters.q);
  const items = productsQuery.data?.items ?? [];
  const meta: Meta = productsQuery.data?.meta ?? { page: 1, limit: PAGE_SIZE, total: 0, pages: 1 };

  const activeCount =
    (filters.subcategory ? 1 : 0) +
    filters.brands.length +
    (filters.minPrice || filters.maxPrice ? 1 : 0) +
    (filters.rating ? 1 : 0) +
    (filters.discount ? 1 : 0) +
    (filters.inStock ? 1 : 0) +
    (!routeCategory && filters.category ? 1 : 0);

  const title = isSearch
    ? `Search results for “${filters.q}”`
    : currentCategory
      ? currentCategory.name
      : filters.category
        ? filters.category.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase())
        : 'All Products';

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [drawerOpen]);

  const goToPage = (page: number) => {
    update({ page: String(page) });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <>
      <Seo
        title={title}
        description={
          currentCategory?.description ||
          `Browse ${title.toLowerCase()} on ShopZone — genuine prices in INR, GST-inclusive, with delivery across India.`
        }
      />

      {/* Page header */}
      <section className="border-b border-line bg-raised/70">
        <div className="container-x py-6 sm:py-8">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-muted">
            <Link to="/" className="hover:text-maroon">
              Home
            </Link>
            <ChevronRightIcon className="h-3.5 w-3.5" />
            {currentCategory || filters.category ? (
              <>
                <Link to="/shop" className="hover:text-maroon">
                  Shop
                </Link>
                <ChevronRightIcon className="h-3.5 w-3.5" />
                <span className="text-ink">{title}</span>
              </>
            ) : (
              <span className="text-ink">{isSearch ? 'Search' : 'Shop'}</span>
            )}
          </nav>

          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="font-display text-[28px] font-extrabold tracking-tight text-ink sm:text-4xl">{title}</h1>
              <p className="mt-1.5 max-w-2xl text-sm text-muted">
                {isSearch
                  ? productsQuery.isLoading
                    ? 'Searching the catalogue…'
                    : `${meta.total} product${meta.total === 1 ? '' : 's'} found matching your search.`
                  : currentCategory?.description ||
                    'Fashion, electronics, beauty, home, footwear, accessories and more — all in one place, all prices inclusive of GST.'}
              </p>
              {isSearch && (
                <button type="button" onClick={() => update({ q: undefined, sort: undefined })} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-maroon hover:underline">
                  <CloseIcon className="h-3.5 w-3.5" /> Clear search
                </button>
              )}
            </div>
            {currentCategory?.image && (
              <img src={currentCategory.image} alt="" className="hidden h-20 w-28 rounded-2xl border border-line object-cover sm:block" loading="lazy" />
            )}
          </div>
        </div>
      </section>

      <div className="container-x py-6 sm:py-8">
        <div className="flex gap-8">
          {/* Desktop filter sidebar */}
          <aside className="hidden w-[248px] shrink-0 lg:block" aria-label="Product filters">
            <div className="sticky top-[136px] max-h-[calc(100vh-160px)] overflow-y-auto pr-1 pb-4">
              <FilterPanel
                filters={filters}
                facets={facetsQuery.data}
                categories={categories ?? []}
                lockedCategory={Boolean(routeCategory)}
                onChange={update}
                onClear={clearAll}
                activeCount={activeCount}
                loadingFacets={facetsQuery.isLoading}
              />
            </div>
          </aside>

          <div className="min-w-0 flex-1">
            {/* Toolbar */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <button type="button" onClick={() => setDrawerOpen(true)} className="btn-outline btn-sm lg:hidden">
                  <SlidersIcon className="h-4 w-4" /> Filters
                  {activeCount > 0 && (
                    <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-maroon px-1.5 text-[10px] font-bold text-white">{activeCount}</span>
                  )}
                </button>
                <p className="text-sm text-muted" aria-live="polite">
                  {productsQuery.isLoading ? (
                    'Loading products…'
                  ) : meta.total === 0 ? (
                    'No products found'
                  ) : (
                    <>
                      Showing <span className="font-semibold text-ink">{(meta.page - 1) * meta.limit + 1}–{Math.min(meta.page * meta.limit, meta.total)}</span> of{' '}
                      <span className="font-semibold text-ink">{meta.total}</span>
                    </>
                  )}
                </p>
              </div>

              <label className="flex items-center gap-2 text-sm">
                <span className="hidden text-muted sm:inline">Sort by</span>
                <select
                  aria-label="Sort products"
                  value={filters.sort}
                  onChange={(e) => update({ sort: e.target.value })}
                  className="input h-9 w-[170px] rounded-full py-1.5 pl-3.5 pr-9 text-[13px]"
                >
                  {SORT_OPTIONS.filter((o) => o.value !== 'relevance' || isSearch || filters.sort === 'relevance').map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Active filter chips */}
            {activeCount > 0 && (
              <div className="mb-5 flex flex-wrap items-center gap-2">
                {!routeCategory && filters.category && (
                  <FilterChip label={currentCategory?.name ?? filters.category} onRemove={() => update({ category: undefined, subcategory: undefined, brand: undefined })} />
                )}
                {filters.subcategory && <FilterChip label={filters.subcategory.replace(/-/g, ' ')} onRemove={() => update({ subcategory: undefined })} />}
                {filters.brands.map((b) => (
                  <FilterChip key={b} label={b} onRemove={() => update({ brand: filters.brands.filter((x) => x !== b).join(',') || undefined })} />
                ))}
                {(filters.minPrice || filters.maxPrice) && (
                  <FilterChip
                    label={`₹${filters.minPrice || '0'} – ${filters.maxPrice ? `₹${filters.maxPrice}` : 'Any'}`}
                    onRemove={() => update({ minPrice: undefined, maxPrice: undefined })}
                  />
                )}
                {filters.rating && <FilterChip label={`${filters.rating}★ & above`} onRemove={() => update({ rating: undefined })} />}
                {filters.discount && <FilterChip label={`${filters.discount}% off or more`} onRemove={() => update({ discount: undefined })} />}
                {filters.inStock && <FilterChip label="In stock only" onRemove={() => update({ inStock: undefined })} />}
                <button type="button" onClick={clearAll} className="text-xs font-semibold text-maroon underline-offset-4 hover:underline">
                  Clear all
                </button>
              </div>
            )}

            {/* Product grid */}
            {productsQuery.isError ? (
              <ErrorState
                title="Could not load products"
                message={(productsQuery.error as Error).message}
                onRetry={() => void productsQuery.refetch()}
              />
            ) : productsQuery.isLoading ? (
              <ProductGridSkeleton count={8} />
            ) : items.length === 0 ? (
              <EmptyState
                icon={<SearchIcon className="h-8 w-8" />}
                title="No products match these filters"
                message="Try removing a filter, widening your price range or searching for a different keyword."
                action={
                  <>
                    <button type="button" onClick={clearAll} className="btn-primary">
                      Clear filters
                    </button>
                    <Link to="/shop" className="btn-outline">
                      Browse everything
                    </Link>
                  </>
                }
              />
            ) : (
              <>
                <div className={clsx('grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4', productsQuery.isFetching && 'opacity-60 transition-opacity')}>
                  {items.map((p) => (
                    <ProductCard key={p._id} product={p} />
                  ))}
                </div>

                {meta.pages > 1 && <Pagination page={meta.page} pages={meta.pages} onChange={goToPage} />}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Mobile filter drawer */}
      {drawerOpen &&
        createPortal(
          <div className="no-print fixed inset-0 z-[65] lg:hidden" role="dialog" aria-modal="true" aria-label="Filter products">
            <div className="absolute inset-0 bg-ink/50 animate-fade-in" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
            <div className="absolute inset-y-0 right-0 flex w-[90%] max-w-sm flex-col bg-surface shadow-lift animate-slide-in-right">
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <h2 className="font-display text-lg font-bold text-ink">Filters</h2>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close filters"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-ink hover:bg-ink/5"
                >
                  <CloseIcon className="h-5 w-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-5 py-4">
                <FilterPanel
                  filters={filters}
                  facets={facetsQuery.data}
                  categories={categories ?? []}
                  lockedCategory={Boolean(routeCategory)}
                  onChange={update}
                  onClear={clearAll}
                  activeCount={activeCount}
                  loadingFacets={facetsQuery.isLoading}
                />
              </div>
              <div className="border-t border-line p-4">
                <button type="button" onClick={() => setDrawerOpen(false)} className="btn-primary w-full">
                  Show {meta.total} result{meta.total === 1 ? '' : 's'}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-maroon/20 bg-maroon/[0.05] py-1 pl-3 pr-1.5 text-xs font-medium capitalize text-maroon">
      {label}
      <button type="button" onClick={onRemove} aria-label={`Remove filter ${label}`} className="flex h-5 w-5 items-center justify-center rounded-full transition-colors hover:bg-maroon/10">
        <CloseIcon className="h-3 w-3" />
      </button>
    </span>
  );
}

/* ------------------------------- Filter panel ------------------------------ */

function FilterPanel({
  filters,
  facets,
  categories,
  lockedCategory,
  onChange,
  onClear,
  activeCount,
  loadingFacets,
}: {
  filters: Filters;
  facets?: Facets;
  categories: Category[];
  lockedCategory: boolean;
  onChange: (patch: Record<string, string | undefined>) => void;
  onClear: () => void;
  activeCount: number;
  loadingFacets: boolean;
}) {
  const [minInput, setMinInput] = useState(filters.minPrice);
  const [maxInput, setMaxInput] = useState(filters.maxPrice);
  const [priceError, setPriceError] = useState('');

  useEffect(() => {
    setMinInput(filters.minPrice);
    setMaxInput(filters.maxPrice);
    setPriceError('');
  }, [filters.minPrice, filters.maxPrice]);

  const applyPrice = () => {
    const min = minInput.trim() === '' ? undefined : Number(minInput);
    const max = maxInput.trim() === '' ? undefined : Number(maxInput);
    if ((min !== undefined && (!Number.isFinite(min) || min < 0)) || (max !== undefined && (!Number.isFinite(max) || max < 0))) {
      setPriceError('Enter valid rupee amounts.');
      return;
    }
    if (min !== undefined && max !== undefined && min > max) {
      setPriceError('Minimum price cannot be more than maximum.');
      return;
    }
    setPriceError('');
    onChange({ minPrice: min !== undefined ? String(Math.round(min)) : undefined, maxPrice: max !== undefined ? String(Math.round(max)) : undefined });
  };

  const toggleBrand = (name: string) => {
    const next = filters.brands.includes(name) ? filters.brands.filter((b) => b !== name) : [...filters.brands, name];
    onChange({ brand: next.join(',') || undefined });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
          <SlidersIcon className="h-4 w-4 text-maroon" /> Filters
        </h2>
        {activeCount > 0 && (
          <button type="button" onClick={onClear} className="text-xs font-semibold text-maroon hover:underline">
            Clear all
          </button>
        )}
      </div>

      {!lockedCategory && (
        <FilterSection title="Category">
          <select
            aria-label="Category"
            value={filters.category}
            onChange={(e) => onChange({ category: e.target.value || undefined, subcategory: undefined, brand: undefined })}
            className="input py-2 text-[13px]"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </FilterSection>
      )}

      <FilterSection title="Subcategory">
        {loadingFacets && !facets ? (
          <div className="space-y-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-5 w-40" />
          </div>
        ) : facets?.subcategories?.length ? (
          <div className="flex flex-wrap gap-2">
            {facets.subcategories.map((s) => {
              const active = filters.subcategory === s.slug;
              return (
                <button
                  key={s.slug}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange({ subcategory: active ? undefined : s.slug })}
                  className={clsx('chip py-1.5', active && 'chip-active')}
                >
                  {s.name} <span className={clsx('text-[10px]', active ? 'text-white/70' : 'text-muted/70')}>{s.count}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-muted">No subcategories here.</p>
        )}
      </FilterSection>

      <FilterSection title="Brand">
        {loadingFacets && !facets ? (
          <div className="space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-5 w-full" />
            ))}
          </div>
        ) : facets?.brands?.length ? (
          <div className="no-scrollbar max-h-52 space-y-1 overflow-y-auto pr-1">
            {facets.brands.map((b) => (
              <label key={b.name} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-[13px] transition-colors hover:bg-raised">
                <input
                  type="checkbox"
                  checked={filters.brands.includes(b.name)}
                  onChange={() => toggleBrand(b.name)}
                  className="h-4 w-4 shrink-0 rounded border-line accent-[#7B1835]"
                />
                <span className="min-w-0 flex-1 truncate text-ink">{b.name}</span>
                <span className="text-[11px] text-muted">{b.count}</span>
              </label>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted">No brands available.</p>
        )}
      </FilterSection>

      <FilterSection title="Price (₹)">
        <div className="flex items-end gap-2">
          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-[11px] text-muted">Min</span>
            <input
              type="number"
              min={0}
              inputMode="numeric"
              value={minInput}
              onChange={(e) => setMinInput(e.target.value)}
              placeholder={facets ? String(Math.floor(facets.price.min / 100)) : '0'}
              className="input py-2 text-[13px]"
            />
          </label>
          <span className="pb-2 text-muted">–</span>
          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-[11px] text-muted">Max</span>
            <input
              type="number"
              min={0}
              inputMode="numeric"
              value={maxInput}
              onChange={(e) => setMaxInput(e.target.value)}
              placeholder={facets ? String(Math.ceil(facets.price.max / 100)) : 'Any'}
              className="input py-2 text-[13px]"
            />
          </label>
        </div>
        {priceError && (
          <p className="mt-1.5 text-xs font-medium text-danger" role="alert">
            {priceError}
          </p>
        )}
        <button type="button" onClick={applyPrice} className="btn-soft btn-sm mt-2.5 w-full">
          Apply price
        </button>
      </FilterSection>

      <FilterSection title="Customer rating">
        <div className="flex flex-wrap gap-2">
          {RATING_OPTIONS.map((r) => {
            const active = filters.rating === String(r);
            return (
              <button
                key={r}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ rating: active ? undefined : String(r) })}
                className={clsx('chip py-1.5', active && 'chip-active')}
              >
                {r}★ &amp; above
              </button>
            );
          })}
        </div>
      </FilterSection>

      <FilterSection title="Discount">
        <div className="flex flex-wrap gap-2">
          {DISCOUNT_OPTIONS.map((d) => {
            const active = filters.discount === String(d);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ discount: active ? undefined : String(d) })}
                className={clsx('chip py-1.5', active && 'chip-active')}
              >
                {d}% off or more
              </button>
            );
          })}
        </div>
      </FilterSection>

      <FilterSection title="Availability">
        <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-ink">
          <input
            type="checkbox"
            checked={filters.inStock}
            onChange={(e) => onChange({ inStock: e.target.checked ? 'true' : undefined })}
            className="h-4 w-4 rounded border-line accent-[#7B1835]"
          />
          In stock only
        </label>
      </FilterSection>
    </div>
  );
}

function FilterSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-line pt-4 first:border-t-0 first:pt-0">
      <h3 className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">{title}</h3>
      {children}
    </div>
  );
}

/* -------------------------------- Pagination ------------------------------- */

function Pagination({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  const nums = useMemo(() => {
    const out: number[] = [];
    const start = Math.max(1, Math.min(page - 2, pages - 4));
    const end = Math.min(pages, start + 4);
    for (let i = start; i <= end; i++) out.push(i);
    return out;
  }, [page, pages]);

  return (
    <nav className="mt-10 flex flex-wrap items-center justify-center gap-1.5" aria-label="Pagination">
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        className="flex h-9 items-center gap-1 rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-maroon/40 hover:text-maroon disabled:pointer-events-none disabled:opacity-40"
      >
        <ChevronLeftIcon className="h-4 w-4" /> Prev
      </button>
      {nums[0] > 1 && (
        <>
          <PageBtn n={1} active={page === 1} onClick={onChange} />
          {nums[0] > 2 && <span className="px-1 text-muted">…</span>}
        </>
      )}
      {nums.map((n) => (
        <PageBtn key={n} n={n} active={n === page} onClick={onChange} />
      ))}
      {nums[nums.length - 1] < pages && (
        <>
          {nums[nums.length - 1] < pages - 1 && <span className="px-1 text-muted">…</span>}
          <PageBtn n={pages} active={page === pages} onClick={onChange} />
        </>
      )}
      <button
        type="button"
        onClick={() => onChange(page + 1)}
        disabled={page >= pages}
        className="flex h-9 items-center gap-1 rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-maroon/40 hover:text-maroon disabled:pointer-events-none disabled:opacity-40"
      >
        Next <ChevronRightIcon className="h-4 w-4" />
      </button>
    </nav>
  );
}

function PageBtn({ n, active, onClick }: { n: number; active: boolean; onClick: (p: number) => void }) {
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      onClick={() => onClick(n)}
      className={clsx(
        'flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold transition-colors',
        active ? 'bg-maroon text-white' : 'border border-line bg-surface text-ink hover:border-maroon/40 hover:text-maroon',
      )}
    >
      {n}
    </button>
  );
}

// Re-exported for any page needing the grid icon (keeps tree-shaking simple).
export { GridIcon };
