import { Link } from 'react-router-dom';
import { BagIcon, HomeIcon, SearchIcon } from '../components/Icons';
import { Seo } from '../components/Seo';

export default function NotFound() {
  return (
    <>
      <Seo title="Page not found | ShopZone" description="The page you were looking for could not be found." />
      <div className="container-x flex min-h-[62vh] flex-col items-center justify-center py-16 text-center">
        <p className="eyebrow mb-3">Error 404</p>
        <p className="font-serif text-[88px] leading-none text-maroon sm:text-[120px]" aria-hidden="true">
          404
        </p>
        <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          We can&apos;t find that page
        </h1>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-muted">
          The address may be mistyped, or the page may have moved. Try the homepage, browse the full catalogue or search
          for what you need.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link to="/" className="btn-primary">
            <HomeIcon className="h-4 w-4" /> Back to homepage
          </Link>
          <Link to="/shop" className="btn-outline">
            <BagIcon className="h-4 w-4" /> Browse the shop
          </Link>
          <Link to="/search" className="btn-ghost text-maroon">
            <SearchIcon className="h-4 w-4" /> Search products
          </Link>
        </div>
      </div>
    </>
  );
}
