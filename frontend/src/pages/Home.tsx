import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightIcon, MapPinIcon, ReturnIcon, ShieldIcon, TruckIcon } from '../components/Icons';
import { CampaignBanners } from '../components/CampaignBanners';
import { Newsletter } from '../components/Newsletter';
import { ProductImage } from '../components/ProductImage';
import { ProductRail } from '../components/ProductRail';
import { Reveal } from '../components/Reveal';
import { Seo } from '../components/Seo';
import { Skeleton } from '../components/Skeleton';
import { ErrorState } from '../components/StateViews';
import { api } from '../lib/api';
import { fetchProductsByIds } from '../lib/catalog';
import { CATEGORY_PHOTOS, EDIT_STORIES, HERO_PHOTO } from '../lib/editorial';
import { formatINR } from '../lib/format';
import { gsap, prefersReducedMotion } from '../lib/motion';
import { useRecentlyViewed } from '../store/recentlyViewed';
import type { HomeData, Product } from '../types';

const HeroRings = lazy(() => import('../components/HeroRings'));

export default function Home() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['home'],
    queryFn: () => api<HomeData>('/home'),
    staleTime: 60_000,
  });

  const recentIds = useRecentlyViewed((s) => s.ids);
  const { data: recentFetched } = useQuery({
    queryKey: ['recent-products', recentIds.join(',')],
    queryFn: () => fetchProductsByIds(recentIds),
    enabled: recentIds.length > 0,
    staleTime: 60_000,
  });
  const recentProducts = useMemo(() => {
    if (!recentFetched) return [];
    const map = new Map(recentFetched.map((p) => [p._id, p]));
    return recentIds.map((id) => map.get(id)).filter((p): p is Product => Boolean(p));
  }, [recentFetched, recentIds]);

  const recommended = useMemo(() => {
    if (!data) return [];
    const pools = [data.featured, data.trending, data.bestsellers, data.newArrivals, data.deals];
    const seen = new Set<string>();
    const out: Product[] = [];
    if (recentProducts.length) {
      const cats = new Set(recentProducts.map((p) => (typeof p.category === 'object' ? p.category.slug : '')));
      for (const pool of pools) {
        for (const p of pool) {
          const slug = typeof p.category === 'object' ? p.category.slug : '';
          if (cats.has(slug) && !seen.has(p._id)) {
            seen.add(p._id);
            out.push(p);
          }
          if (out.length >= 8) break;
        }
        if (out.length >= 8) break;
      }
    }
    for (let i = 0; out.length < 8 && pools.some((pool) => i < pool.length); i++) {
      for (const pool of pools) {
        const p = pool[i];
        if (p && !seen.has(p._id)) {
          seen.add(p._id);
          out.push(p);
        }
        if (out.length >= 8) break;
      }
    }
    return out;
  }, [data, recentProducts]);

  return (
    <>
      <Seo
        title="ShopZone — Everything You Love. One Place."
        description="Shop fashion, electronics, beauty, home & living, footwear, accessories and lifestyle picks on ShopZone. Free delivery on orders of ₹999+, easy returns, GST invoices and Cash on Delivery across India."
      />
      <Hero data={data} loading={isLoading} />
      <ServiceTicker />

      {isError && !data ? (
        <ErrorState message="We could not load the storefront right now." onRetry={() => void refetch()} />
      ) : (
        <>
          <CategoryCards data={data} loading={isLoading} />

          <ProductRail
            eyebrow="Popular right now"
            title="Trending Now"
            subtitle="What shoppers across India are adding to their carts this week."
            products={data?.trending}
            viewAllTo="/shop?sort=popular"
            loading={isLoading}
          />

          <ProductRail
            eyebrow="Price drops"
            title="Today's Deals"
            subtitle="Genuine markdowns on listed prices, while stocks last."
            products={data?.deals}
            viewAllTo="/shop?sort=discount"
            loading={isLoading}
          />

          <EditStories />

          <CampaignBanners />

          <ProductRail
            eyebrow="Customer favourites"
            title="Best Sellers"
            subtitle="The products that keep finding their way back into carts."
            products={data?.bestsellers}
            viewAllTo="/shop?sort=popular"
            loading={isLoading}
          />

          <FeaturedBrands data={data} loading={isLoading} />

          <ProductRail
            eyebrow="Just landed"
            title="New Arrivals"
            subtitle="The newest additions to the ShopZone catalogue."
            products={data?.newArrivals}
            viewAllTo="/shop?sort=newest"
            loading={isLoading}
          />

          <ProductRail
            eyebrow="Budget picks"
            title="Under ₹999"
            subtitle="Useful finds under a thousand rupees, GST included."
            products={data?.under999}
            viewAllTo="/shop?maxPrice=999"
            loading={isLoading}
          />

          <ProductRail
            eyebrow="Picked for you"
            title="Recommended for You"
            subtitle={recentProducts.length ? 'Inspired by what you have been browsing lately.' : 'A little bit of everything worth a closer look.'}
            products={recommended}
            viewAllTo="/shop"
            loading={isLoading}
          />

          {recentProducts.length > 0 && (
            <ProductRail title="Recently viewed" subtitle="Pick up where you left off." products={recentProducts} />
          )}
        </>
      )}

      <Newsletter />
    </>
  );
}

/* ---------------------------------- Hero ---------------------------------- */

function Hero({ data, loading }: { data?: HomeData; loading: boolean }) {
  const main = data?.featured?.[0];
  const sectionRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
      tl.from('[data-hero-eyebrow]', { y: 14, autoAlpha: 0, duration: 0.55 }, 0)
        .from('[data-hero-line]', { yPercent: 118, duration: 0.95, stagger: 0.09 }, 0.08)
        .from('[data-hero-copy]', { y: 16, autoAlpha: 0, duration: 0.6 }, 0.4)
        .from('[data-hero-cta]', { y: 14, autoAlpha: 0, duration: 0.55, stagger: 0.08 }, 0.5)
        .from('[data-hero-trust]', { y: 12, autoAlpha: 0, duration: 0.55 }, 0.64)
        .from('[data-hero-photo]', { y: 30, autoAlpha: 0, scale: 0.975, duration: 1, transformOrigin: '50% 70%' }, 0.16)
        .from('[data-hero-chip]', { y: 14, autoAlpha: 0, duration: 0.5 }, 0.78)
        .from('[data-hero-pick]', { y: 20, autoAlpha: 0, duration: 0.6 }, 0.72);

      gsap.to('[data-hero-photo] img', {
        yPercent: 5,
        ease: 'none',
        scrollTrigger: { trigger: section, start: 'top top', end: 'bottom top', scrub: true },
      });
      gsap.to('[data-hero-rings]', {
        yPercent: -10,
        ease: 'none',
        scrollTrigger: { trigger: section, start: 'top top', end: 'bottom top', scrub: true },
      });
    }, section);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={sectionRef} className="relative overflow-hidden border-b border-line bg-bg">
      {/* Deep indigo panel anchors the right side on desktop; hairline arches echo the photo frame. */}
      <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[42%] bg-royal lg:block" aria-hidden="true">
        <div className="absolute -left-36 top-1/2 h-[460px] w-[460px] -translate-y-1/2 rounded-full border border-white/10" />
        <div className="absolute -left-20 top-1/2 h-[300px] w-[300px] -translate-y-1/2 rounded-full border border-white/10" />
      </div>

      <div className="container-x relative grid items-center gap-12 py-10 sm:py-14 lg:grid-cols-[1.02fr_0.98fr] lg:gap-8 lg:py-20">
        <div>
          <p data-hero-eyebrow className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-royal">
            <span className="h-px w-8 bg-copper" aria-hidden="true" />
            The ShopZone edit
          </p>
          <h1 className="mt-5 font-display text-[42px] font-extrabold leading-[1.02] tracking-[-0.03em] text-ink sm:text-[56px] lg:text-[62px]">
            <span className="block overflow-hidden pb-1">
              <span data-hero-line className="block">
                Everything
              </span>
            </span>
            <span className="block overflow-hidden pb-1">
              <span data-hero-line className="block">
                You Love.
              </span>
            </span>
            <span className="block overflow-hidden pb-1">
              <span data-hero-line className="block font-serif text-[42px] font-normal italic leading-[1.04] text-royal sm:text-[56px] lg:text-[64px]">
                One Place.
              </span>
            </span>
          </h1>
          <p data-hero-copy className="mt-5 max-w-lg text-[15px] leading-relaxed text-muted sm:text-base">
            Discover everyday essentials, trending styles and products worth bringing home.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <span data-hero-cta className="inline-flex">
              <Link to="/shop" className="btn-primary btn-lg">
                Explore Collections <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </span>
            <span data-hero-cta className="inline-flex">
              <Link to="/shop?sort=popular" className="btn-outline btn-lg">
                Shop Now
              </Link>
            </span>
          </div>

          <dl data-hero-trust className="mt-9 grid max-w-xl grid-cols-1 gap-5 border-t border-line pt-6 sm:grid-cols-3">
            <TrustItem icon={<TruckIcon className="h-[18px] w-[18px]" />} title="Free delivery" text="On orders of ₹999+" />
            <TrustItem icon={<ReturnIcon className="h-[18px] w-[18px]" />} title="Easy returns" text="Up to 7 days on eligible items" />
            <TrustItem icon={<ShieldIcon className="h-[18px] w-[18px]" />} title="Secure checkout" text="UPI, cards & COD" />
          </dl>
        </div>

        <div className="relative mx-auto mb-6 w-full max-w-[520px] lg:mb-0">
          {/* Offset arch outline framing the photograph */}
          <div
            className="pointer-events-none absolute -left-3 top-4 hidden h-[calc(100%-4.5rem)] w-[84%] rounded-t-[999px] rounded-b-[2.25rem] border border-copper/35 sm:block"
            aria-hidden="true"
          />

          <figure
            data-hero-photo
            className="relative ml-auto aspect-[4/5] w-full overflow-hidden rounded-t-[999px] rounded-b-[2.25rem] border border-line bg-raised shadow-lift sm:w-[84%]"
          >
            <ProductImage
              src={HERO_PHOTO}
              alt="A shopper in a burgundy coat carrying shopping bags"
              priority
              className="h-full w-full scale-[1.03] object-cover object-[50%_22%]"
            />
          </figure>

          <div
            data-hero-chip
            className="absolute left-0 top-10 z-20 hidden items-center gap-2.5 rounded-2xl border border-line bg-surface px-3.5 py-3 shadow-card sm:flex"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-royal/[0.07] text-royal" aria-hidden="true">
              <MapPinIcon className="h-4 w-4" />
            </span>
            <div className="text-xs leading-tight">
              <p className="font-semibold text-ink">Pan-India delivery</p>
              <p className="mt-0.5 text-muted">GST invoice on every order</p>
            </div>
          </div>

          <div
            data-hero-rings
            className="pointer-events-none absolute -bottom-4 -right-2 z-10 hidden h-44 w-44 sm:block sm:h-48 sm:w-48 lg:-right-4 lg:bottom-0 lg:h-60 lg:w-60"
            aria-hidden="true"
          >
            <Suspense fallback={null}>
              <HeroRings className="h-full w-full" />
            </Suspense>
          </div>

          {loading || !main ? (
            <div
              data-hero-pick
              className="absolute -bottom-4 left-0 z-20 w-[76%] max-w-[280px] rounded-2xl border border-line bg-surface p-3 shadow-lift sm:left-2 sm:w-[58%]"
            >
              <Skeleton className="h-2.5 w-20" />
              <div className="mt-2.5 flex items-center gap-3">
                <Skeleton className="h-[68px] w-[64px] shrink-0 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-2/3" />
                  <Skeleton className="h-4 w-16" />
                </div>
              </div>
            </div>
          ) : (
            <Link
              data-hero-pick
              to={`/product/${main.slug}`}
              className="group absolute -bottom-4 left-0 z-20 flex w-[78%] max-w-[290px] items-center gap-3 rounded-2xl border border-line bg-surface p-2.5 shadow-lift transition-transform duration-300 hover:-translate-y-1 sm:left-2 sm:w-[58%]"
            >
              <ProductImage
                src={main.images?.[0]}
                alt={main.title}
                className="h-[72px] w-[64px] shrink-0 rounded-xl bg-raised object-cover"
              />
              <div className="min-w-0">
                <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-copper">Editor&apos;s pick</p>
                <p className="mt-0.5 line-clamp-2 text-[13px] font-semibold leading-snug text-ink transition-colors group-hover:text-royal">
                  {main.title}
                </p>
                <p className="mt-1 flex items-baseline gap-1.5 font-display text-sm font-bold text-royal">
                  {formatINR(main.price)}
                  {main.compareAtPrice && main.compareAtPrice > main.price && (
                    <span className="font-sans text-[11px] font-medium text-muted line-through">{formatINR(main.compareAtPrice)}</span>
                  )}
                </p>
              </div>
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

function TrustItem({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span
        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-royal"
        aria-hidden="true"
      >
        {icon}
      </span>
      <div>
        <dt className="text-[13px] font-semibold text-ink">{title}</dt>
        <dd className="mt-0.5 text-xs leading-snug text-muted">{text}</dd>
      </div>
    </div>
  );
}

/* ------------------------------ Service ticker ----------------------------- */

const TICKER_ITEMS = [
  'Free standard delivery on orders of ₹999+',
  'GST invoice on every order',
  '7-day returns on eligible items',
  'UPI, cards & Cash on Delivery',
  'Delivered across India',
];

function ServiceTicker() {
  const trackRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!trackRef.current || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.to(trackRef.current, { xPercent: -50, duration: 34, ease: 'none', repeat: -1 });
    });
    return () => ctx.revert();
  }, []);

  const group = (duplicate: boolean) => (
    <div className="flex shrink-0 items-center" aria-hidden={duplicate || undefined}>
      {TICKER_ITEMS.map((item) => (
        <span
          key={item}
          className="flex items-center gap-6 whitespace-nowrap px-6 text-[11px] font-medium uppercase tracking-[0.16em] text-[#FBF6EC]/85"
        >
          {item}
          <span className="h-1.5 w-1.5 rotate-45 bg-[#EDCB8B]" aria-hidden="true" />
        </span>
      ))}
    </div>
  );

  return (
    <div className="no-print overflow-hidden border-b border-pine bg-pine text-[#FBF6EC]">
      <div ref={trackRef} className="flex w-max py-2.5">
        {group(false)}
        {group(true)}
      </div>
    </div>
  );
}

/* ------------------------------ Category cards ----------------------------- */

function CategoryCards({ data, loading }: { data?: HomeData; loading: boolean }) {
  return (
    <section className="container-x mt-12 sm:mt-16" aria-labelledby="categories-title">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-1.5">Departments</p>
          <h2 id="categories-title" className="section-title">
            Shop by category
          </h2>
        </div>
        <Link to="/shop" className="btn-ghost btn-sm -mr-2 text-royal">
          All products <ArrowRightIcon className="h-4 w-4" />
        </Link>
      </div>

      <Reveal className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8 lg:gap-4">
        {loading
          ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5] w-full rounded-2xl" />)
          : data?.categories.map((c) => (
              <Link
                key={c.slug}
                to={`/category/${c.slug}`}
                className="group relative block aspect-[4/5] overflow-hidden rounded-2xl border border-line bg-raised"
              >
                <ProductImage
                  src={CATEGORY_PHOTOS[c.slug] ?? c.image}
                  alt=""
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
                />
                <span
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/20 to-transparent"
                  aria-hidden="true"
                />
                <span className="absolute inset-x-0 bottom-0 p-3">
                  <span className="block font-display text-[14px] font-semibold leading-tight text-white">{c.name}</span>
                  {typeof c.productCount === 'number' && (
                    <span className="mt-0.5 block text-[11px] leading-tight text-white/70">
                      {c.productCount} product{c.productCount === 1 ? '' : 's'}
                    </span>
                  )}
                </span>
              </Link>
            ))}
      </Reveal>
    </section>
  );
}

/* ------------------------------ Editorial edits ---------------------------- */

function EditStories() {
  const sectionRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>('[data-edit-photo]', section).forEach((el) => {
        gsap.fromTo(
          el,
          { yPercent: -4 },
          {
            yPercent: 4,
            ease: 'none',
            scrollTrigger: { trigger: el.closest('a') ?? el, start: 'top bottom', end: 'bottom top', scrub: true },
          },
        );
      });
    }, section);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={sectionRef} className="container-x mt-14 sm:mt-20" aria-labelledby="edit-title">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-1.5">The ShopZone Edit</p>
          <h2 id="edit-title" className="section-title">
            Three ways to shop this week
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-muted">
            Focused edits from across the catalogue — a good place to start when you are not sure where to begin.
          </p>
        </div>
        <Link to="/shop" className="btn-ghost btn-sm -mr-2 text-royal">
          Browse everything <ArrowRightIcon className="h-4 w-4" />
        </Link>
      </div>

      <Reveal className="grid gap-4 md:grid-cols-3" stagger={0.1}>
        {EDIT_STORIES.map((s) => (
          <Link
            key={s.title}
            to={s.to}
            className="group relative flex min-h-[360px] flex-col justify-end overflow-hidden rounded-3xl border border-line bg-ink p-6 text-white shadow-card transition-shadow duration-300 hover:shadow-lift sm:min-h-[430px]"
          >
            <span className="absolute inset-x-0 -bottom-[6%] -top-[6%]" data-edit-photo aria-hidden="true">
              <ProductImage
                src={s.image}
                alt=""
                className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
              />
            </span>
            <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/35 to-ink/5" aria-hidden="true" />
            <div className="relative">
              <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#EDCB8B]">
                <span>{s.index}</span>
                <span className="h-px w-5 bg-[#EDCB8B]/60" aria-hidden="true" />
                <span>{s.kicker}</span>
              </p>
              <h3 className="mt-2.5 font-serif text-[30px] leading-[1.08] text-white">{s.title}</h3>
              <p className="mt-2 max-w-[300px] text-[13.5px] leading-relaxed text-white/80">{s.text}</p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                {s.cta}
                <ArrowRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </span>
            </div>
          </Link>
        ))}
      </Reveal>
    </section>
  );
}

/* ----------------------------- Featured brands ----------------------------- */

function FeaturedBrands({ data, loading }: { data?: HomeData; loading: boolean }) {
  if (!loading && !data?.brands?.length) return null;
  return (
    <section className="container-x mt-14 sm:mt-20" aria-labelledby="brands-title">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow mb-1.5">Featured brands</p>
          <h2 id="brands-title" className="section-title">
            Brands in the spotlight
          </h2>
        </div>
        <Link to="/shop" className="btn-ghost btn-sm -mr-2 text-royal">
          Browse all brands <ArrowRightIcon className="h-4 w-4" />
        </Link>
      </div>

      <Reveal className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {loading
          ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[76px] rounded-2xl" />)
          : data!.brands.map((b) => (
              <Link
                key={b.name}
                to={`/shop?brand=${encodeURIComponent(b.name)}`}
                className="group flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-royal/30 hover:shadow-card"
              >
                <ProductImage src={b.image} alt="" className="h-12 w-12 shrink-0 rounded-full bg-raised object-cover" />
                <span className="min-w-0">
                  <span className="block truncate font-display text-sm font-semibold text-ink transition-colors group-hover:text-royal">
                    {b.name}
                  </span>
                  <span className="block truncate text-[11px] text-muted">
                    {b.count} item{b.count === 1 ? '' : 's'} · from {formatINR(b.minPrice)}
                  </span>
                </span>
              </Link>
            ))}
      </Reveal>
    </section>
  );
}
