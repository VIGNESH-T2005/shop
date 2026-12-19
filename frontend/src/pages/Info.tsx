import { Link, useParams } from 'react-router-dom';
import {
  ArrowRightIcon,
  BanknoteIcon,
  ChevronRightIcon,
  PackageIcon,
  ReturnIcon,
  ShieldIcon,
  TruckIcon,
} from '../components/Icons';
import { ProductImage } from '../components/ProductImage';
import { Seo } from '../components/Seo';
import { EmptyState } from '../components/StateViews';
import { INFO_PHOTOS } from '../lib/editorial';

const CONTENT: Record<
  string,
  {
    eyebrow: string;
    title: string;
    intro: string;
    facts?: { label: string; value: string }[];
    sections: { heading: string; body: string[] }[];
  }
> = {
  shipping: {
    eyebrow: 'Help centre',
    title: 'Shipping & delivery',
    intro:
      'ShopZone delivers across India with two clearly priced options. Standard delivery is free on orders of ₹999 or more after discounts; below that it is a flat ₹49.',
    sections: [
      {
        heading: 'Delivery options and timelines',
        body: [
          'Standard Delivery takes 3–5 business days to metro cities and up to 7 business days for remote PIN codes. It costs ₹49 and becomes free when your order subtotal after discounts is ₹999 or more.',
          'Express Delivery takes 1–2 business days to metro PIN codes and costs ₹149. Delivery estimates start once your order is confirmed and are shown at checkout and on your order page.',
        ],
      },
      {
        heading: 'PIN code serviceability',
        body: [
          'Use the PIN code check on any product page to see estimated delivery dates and whether Cash on Delivery is available for your area before you buy. We currently serve all six-digit Indian PIN codes that start with 1 to 9.',
          'If a PIN code is not serviceable, you can still ship to another address across India.',
        ],
      },
      {
        heading: 'Charges and taxes',
        body: [
          'All product prices are shown in Indian Rupees and are inclusive of GST. Each product carries its own GST rate (0%, 5%, 12%, 18% or 28%) which is displayed on the product page and itemised in your invoice. Shipping is also inclusive of 18% GST.',
          'There are no hidden fees — the total you see at checkout is the total you pay.',
        ],
      },
      {
        heading: 'Order tracking',
        body: [
          'Once signed in, open My Orders to see a live timeline of your delivery from Confirmed through Processing, Shipped, Out for Delivery and Delivered.',
          'This demonstration store uses simulated tracking: orders are not linked to a real courier and status updates are managed by the store team.',
        ],
      },
    ],
  },
  returns: {
    eyebrow: 'Help centre',
    title: 'Returns & refunds',
    intro:
      'We want you to love what you order. Eligible products can be returned within the return window shown on the product page — usually 7 days from delivery.',
    sections: [
      {
        heading: 'How to cancel an order',
        body: [
          'You can cancel any order yourself from the order details page as long as it has not been shipped yet (Pending, Confirmed or Processing). Stock is released immediately and any demo payment is marked as refunded.',
          'Once an order is shipped, cancellation is no longer available online.',
        ],
      },
      {
        heading: 'Return eligibility',
        body: [
          'Products with a return window greater than zero days are eligible, provided they are unused, in original packaging and with all tags intact. Innerwear, cosmetics that have been opened and final-sale items are not returnable.',
          'The exact return window is displayed on each product page under the delivery information.',
        ],
      },
      {
        heading: 'Refunds',
        body: [
          'Refunds for prepaid orders are processed to the original payment method. In this demonstration store, refunds are simulated instantly and no real money is moved.',
          'Cash on Delivery orders are refunded as store credit in a real store; in this demo they are marked refunded once processed.',
        ],
      },
      {
        heading: 'Damaged or wrong items',
        body: [
          'If your order arrives damaged or with the wrong item, contact support with your order number and photos within 48 hours of delivery so we can arrange a replacement or refund.',
        ],
      },
    ],
  },
  about: {
    eyebrow: 'Our story',
    title: 'About ShopZone',
    intro:
      'ShopZone brings together fashion, electronics, beauty, home & living, footwear, accessories and lifestyle products in one warm, easy-to-browse place.',
    facts: [
      { label: 'Products', value: '100' },
      { label: 'Departments', value: '8' },
      { label: 'Delivery', value: 'Pan-India' },
      { label: 'GST invoices', value: 'Every order' },
    ],
    sections: [
      {
        heading: 'Built for Indian shoppers',
        body: [
          'Every price is in Indian Rupees with GST included and itemised in your invoice. We deliver across India, accept UPI, cards and Cash on Delivery, and validate Indian mobile numbers, PIN codes and state names at every step.',
          'The catalogue spans 100 products from trusted brands across eight categories, with honest ratings and reviews from customers.',
        ],
      },
      {
        heading: 'A demonstration storefront',
        body: [
          'ShopZone is a full-stack project built with the MERN stack. Payments marked “Demo payment” are simulated and never move real money; order tracking is simulated too.',
          'If Stripe test mode is configured on the server, Stripe Checkout also appears as a clearly labelled test-mode option.',
        ],
      },
      {
        heading: 'What we care about',
        body: [
          'Clear pricing, accurate product information, secure accounts and a checkout that respects your time. Everything you love, one place.',
        ],
      },
    ],
  },
  privacy: {
    eyebrow: 'Legal',
    title: 'Privacy & terms',
    intro:
      'We keep ShopZone simple and privacy-respecting. Here is what we store when you use the store, and how it is protected.',
    sections: [
      {
        heading: 'What we collect',
        body: [
          'When you create an account we store your name, email address and a securely hashed password (never the password itself). You may optionally save delivery addresses and a wishlist.',
          'When you place an order we store the items, prices, GST breakdown, delivery address, email, mobile number and the payment reference. Demo card payments store only the last 4 digits you type as a reference — never a full card number or CVV.',
        ],
      },
      {
        heading: 'How your session is protected',
        body: [
          'Sign-in uses short-lived access cookies and rotating refresh cookies that are http-only, same-site protected and never stored in browser localStorage. Signing out, resetting a password or changing your password invalidates active sessions.',
          'API requests are rate-limited, validated on the server and protected by strict CORS and security headers.',
        ],
      },
      {
        heading: 'Payments',
        body: [
          'Demo payment methods (UPI demo, card demo and Cash on Delivery) never contact a payment network and move no real money. Where Stripe test mode is enabled, payment details are handled entirely on Stripe’s hosted page and never touch ShopZone servers.',
        ],
      },
      {
        heading: 'Terms of use',
        body: [
          'ShopZone is provided as a demonstration e-commerce platform for learning and evaluation. Prices, stock levels, reviews, orders and tracking are illustrative and may be reset by the site administrator.',
        ],
      },
    ],
  },
};

const QUICK_LINKS = [
  { to: '/info/shipping', label: 'Shipping & delivery', icon: <TruckIcon className="h-4 w-4" /> },
  { to: '/info/returns', label: 'Returns & refunds', icon: <ReturnIcon className="h-4 w-4" /> },
  { to: '/info/about', label: 'About ShopZone', icon: <PackageIcon className="h-4 w-4" /> },
  { to: '/info/privacy', label: 'Privacy & terms', icon: <ShieldIcon className="h-4 w-4" /> },
];

export default function Info() {
  const { topic = '' } = useParams();
  const content = CONTENT[topic];

  if (!content) {
    return (
      <div className="container-x py-10">
        <EmptyState
          icon={<PackageIcon className="h-8 w-8" />}
          title="Page not found"
          message="We couldn't find that help article. Try one of the links below."
          action={
            <Link to="/info/shipping" className="btn-primary">
              Shipping &amp; delivery
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <>
      <Seo title={`${content.title} | ShopZone`} description={content.intro.slice(0, 155)} />

      <section className="relative overflow-hidden border-b border-line bg-ink text-white">
        <ProductImage
          src={INFO_PHOTOS[topic] ?? INFO_PHOTOS.about}
          alt=""
          priority
          className="absolute inset-0 h-full w-full object-cover opacity-70"
        />
        <span
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-ink via-ink/80 to-ink/30"
          aria-hidden="true"
        />
        <div className="container-x relative py-10 sm:py-14">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-white/70">
            <Link to="/" className="hover:text-white">
              Home
            </Link>
            <ChevronRightIcon className="h-3.5 w-3.5" />
            <span>Help centre</span>
            <ChevronRightIcon className="h-3.5 w-3.5" />
            <span className="text-white/90">{content.title}</span>
          </nav>
          <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F3C36B]">{content.eyebrow}</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight sm:text-[40px]">{content.title}</h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-white/80">{content.intro}</p>
        </div>
      </section>

      <div className="container-x py-8 sm:py-10">
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
          <article className="space-y-5">
            {content.facts && (
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {content.facts.map((f) => (
                  <div key={f.label} className="rounded-2xl border border-line bg-surface px-4 py-4">
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{f.label}</dt>
                    <dd className="mt-1 font-display text-lg font-bold text-maroon sm:text-xl">{f.value}</dd>
                  </div>
                ))}
              </dl>
            )}

            {content.sections.map((s, i) => (
              <section key={s.heading} className="card p-5 sm:p-7">
                <div className="flex items-baseline gap-3">
                  <span className="font-serif text-lg italic text-maroon/55" aria-hidden="true">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <h2 className="font-display text-xl font-bold text-ink">{s.heading}</h2>
                </div>
                {s.body.map((p) => (
                  <p key={p} className="mt-3 text-sm leading-relaxed text-ink/70">
                    {p}
                  </p>
                ))}
              </section>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-raised/60 px-5 py-4">
              <p className="text-sm text-muted">Still have a question? Explore the store or track an existing order.</p>
              <div className="flex flex-wrap gap-2.5">
                <Link to="/orders" className="btn-outline btn-sm">
                  My orders
                </Link>
                <Link to="/shop" className="btn-primary btn-sm">
                  Continue shopping <ArrowRightIcon className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </article>

          <aside className="space-y-4 lg:sticky lg:top-[140px]">
            <nav aria-label="Help topics" className="card p-4">
              <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Help centre</p>
              <ul className="space-y-0.5">
                {QUICK_LINKS.map((l) => {
                  const active = l.to.endsWith(`/${topic}`);
                  return (
                    <li key={l.to}>
                      <Link
                        to={l.to}
                        aria-current={active ? 'page' : undefined}
                        className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                          active ? 'bg-maroon text-white' : 'text-ink/80 hover:bg-raised hover:text-maroon'
                        }`}
                      >
                        {l.icon}
                        {l.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="card p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                <BanknoteIcon className="h-4 w-4 text-saffron" /> Secure payments
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                UPI, cards, Stripe test mode and Cash on Delivery. All prices in INR with GST included.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
