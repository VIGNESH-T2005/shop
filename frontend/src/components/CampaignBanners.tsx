import clsx from 'clsx';
import { Link } from 'react-router-dom';
import { ArrowRightIcon } from './Icons';
import { ProductImage } from './ProductImage';

interface Campaign {
  id: string;
  festival: string;
  title: string;
  text: string;
  cta: string;
  to: string;
  image: string;
  tricolor?: boolean;
}

/** Campaign-only seasonal edits. No invented discounts or countdowns: prices are the catalogue prices. */
const CAMPAIGNS: Campaign[] = [
  {
    id: 'diwali',
    festival: 'Diwali',
    title: 'The Diwali Gifting Edit',
    text: 'Warm lamps, serveware and thoughtful gifts for a brightly lit home.',
    cta: 'Explore Diwali picks',
    to: '/shop?category=home-living',
    image: '/images/editorial/campaign-diwali.jpg',
  },
  {
    id: 'pongal',
    festival: 'Pongal',
    title: 'Pongal Harvest Picks',
    text: 'Kitchen helpers and everyday staples for the harvest season.',
    cta: 'Shop Pongal picks',
    to: '/shop?category=home-living&subcategory=kitchen-dining',
    image: '/images/editorial/campaign-pongal.jpg',
  },
  {
    id: 'onam',
    festival: 'Onam',
    title: 'Onam Sadya Essentials',
    text: 'Serveware, cookware and little touches for a generous sadya.',
    cta: 'Browse Onam edit',
    to: '/shop?category=home-living&subcategory=kitchen-dining',
    image: '/images/editorial/campaign-onam.jpg',
  },
  {
    id: 'eid',
    festival: 'Eid',
    title: 'Eid Mubarak Edit',
    text: 'Fragrances, festive outfits and gifts to share with loved ones.',
    cta: 'See Eid collection',
    to: '/shop?category=beauty&subcategory=fragrances',
    image: '/images/editorial/campaign-eid.jpg',
  },
  {
    id: 'independence-day',
    festival: 'Independence Day',
    title: 'Freedom to Shop Local',
    text: 'A showcase of homegrown labels and everyday Indian favourites.',
    cta: 'Discover homegrown labels',
    to: '/shop?q=Kora',
    image: '/images/editorial/campaign-independence-day.jpg',
    tricolor: true,
  },
  {
    id: 'republic-day',
    festival: 'Republic Day',
    title: 'Republic Day Carnival',
    text: 'Popular picks across fashion, tech and home for the long weekend.',
    cta: 'Browse popular picks',
    to: '/shop?sort=popular',
    image: '/images/editorial/campaign-republic-day.jpg',
    tricolor: true,
  },
  {
    id: 'christmas',
    festival: 'Christmas',
    title: 'Christmas Gifting',
    text: 'Accessories, sweet treats and small joys to tuck under the tree.',
    cta: 'Unwrap gift picks',
    to: '/shop?category=accessories',
    image: '/images/editorial/campaign-christmas.jpg',
  },
];

export function CampaignBanners() {
  return (
    <section className="container-x mt-14 sm:mt-20" aria-labelledby="campaigns-title">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-1.5">Festival campaigns</p>
          <h2 id="campaigns-title" className="section-title">
            Seven festivals, seven edits
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-muted">
            Seasonal picks for Diwali, Pongal, Onam, Eid, Independence Day, Republic Day and Christmas — all at their
            regular catalogue prices.
          </p>
        </div>
        <span className="chip border-line bg-surface text-muted">Regular prices, all season</span>
      </div>

      <div className="rail pb-3">
        {CAMPAIGNS.map((c, index) => (
          <Link
            key={c.id}
            to={c.to}
            className="group relative flex min-h-[360px] w-[272px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-3xl border border-line/60 bg-ink p-5 text-white shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-lift sm:w-[308px]"
          >
            <ProductImage
              src={c.image}
              alt=""
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
            />
            <span
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/95 via-ink/45 to-ink/10"
              aria-hidden="true"
            />

            {c.tricolor && (
              <span className="absolute inset-x-0 top-0 z-10 flex h-1" aria-hidden="true">
                <span className="flex-1 bg-[#E86B32]" />
                <span className="flex-1 bg-[#FBF6EC]" />
                <span className="flex-1 bg-[#1B7A4B]" />
              </span>
            )}

            <div className="relative flex items-start justify-between gap-3">
              <span
                className={clsx(
                  'inline-flex rounded-full border border-white/25 bg-ink/40 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/95',
                  c.tricolor && 'mt-1',
                )}
              >
                {c.festival}
              </span>
              <span className="font-serif text-sm italic text-white/65" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
            </div>

            <div className="relative">
              <h3 className="max-w-[230px] font-serif text-[27px] leading-[1.1] text-white">{c.title}</h3>
              <p className="mt-2 max-w-[250px] text-[13px] leading-relaxed text-white/80">{c.text}</p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#EDCB8B]">
                {c.cta}
                <ArrowRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
