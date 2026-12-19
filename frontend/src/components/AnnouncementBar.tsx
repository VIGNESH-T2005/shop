import { ReturnIcon, ShieldIcon, TruckIcon } from './Icons';

export function AnnouncementBar() {
  return (
    <div className="no-print bg-maroon text-[#FFF8ED]">
      <div className="container-x flex h-9 items-center justify-center gap-6 text-[12px] font-medium tracking-wide sm:justify-between">
        <p className="flex items-center gap-1.5">
          <TruckIcon className="h-3.5 w-3.5 text-[#F3C36B]" />
          <span className="sm:hidden">Free delivery on orders of ₹999+</span>
          <span className="hidden sm:inline">Free standard delivery on orders of ₹999+</span>
        </p>
        <div className="hidden items-center gap-6 sm:flex">
          <p className="flex items-center gap-1.5">
            <ReturnIcon className="h-3.5 w-3.5 text-[#F3C36B]" /> 7-day easy returns on eligible items
          </p>
          <p className="hidden items-center gap-1.5 lg:flex">
            <ShieldIcon className="h-3.5 w-3.5 text-[#F3C36B]" /> UPI, Cards &amp; Cash on Delivery
          </p>
        </div>
      </div>
    </div>
  );
}
