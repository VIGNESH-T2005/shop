import { Link } from 'react-router-dom';
import { BagIcon } from './Icons';

export function Logo({ onClick, light = false }: { onClick?: () => void; light?: boolean }) {
  return (
    <Link to="/" onClick={onClick} className="flex shrink-0 items-center gap-2.5" aria-label="ShopZone home">
      <span
        className={`flex h-9 w-9 items-center justify-center rounded-xl shadow-sm ${
          light ? 'bg-[#FFF8ED] text-maroon' : 'bg-maroon text-bg'
        }`}
      >
        <BagIcon className="h-[19px] w-[19px]" strokeWidth={2.1} />
      </span>
      <span className={`font-display text-[22px] font-extrabold leading-none tracking-tight ${light ? 'text-white' : 'text-ink'}`}>
        Shop<span className={light ? 'text-[#F3C36B]' : 'text-maroon'}>Zone</span>
      </span>
    </Link>
  );
}
