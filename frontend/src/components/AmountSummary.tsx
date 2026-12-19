import clsx from 'clsx';
import type { ReactNode } from 'react';
import { formatINR } from '../lib/format';
import type { GstBucket } from '../types';

/**
 * Server-priced totals panel. All amounts are integer paise and GST is already included in prices.
 * Shared by the cart, checkout, confirmation and order detail views so the numbers always read the same.
 */
export function AmountSummary({
  subtotal,
  discount,
  shipping,
  total,
  gstBreakdown,
  couponCode,
  title = 'Price details',
  freeShippingGap,
  shippingMethod,
  footer,
  className,
}: {
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  gstBreakdown: GstBucket[];
  couponCode?: string;
  title?: string;
  freeShippingGap?: number;
  shippingMethod?: string;
  footer?: ReactNode;
  className?: string;
}) {
  const hasGst = gstBreakdown && gstBreakdown.length > 0;
  const gstTotal = hasGst ? gstBreakdown.reduce((n, b) => n + b.tax, 0) : 0;
  return (
    <section className={clsx('rounded-2xl border border-line bg-surface p-5 sm:p-6', className)} aria-label={title}>
      <h2 className="font-display text-lg font-bold text-ink">{title}</h2>

      <dl className="mt-4 space-y-2.5 text-sm">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">Item subtotal</dt>
          <dd className="font-medium tabular-nums text-ink">{formatINR(subtotal)}</dd>
        </div>
        {discount > 0 && (
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">
              Coupon discount{couponCode ? <span className="ml-1.5 rounded bg-ok/10 px-1.5 py-0.5 text-[11px] font-semibold text-ok">{couponCode}</span> : null}
            </dt>
            <dd className="font-medium tabular-nums text-ok">−{formatINR(discount)}</dd>
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">
            Shipping{shippingMethod ? <span className="ml-1 text-xs text-muted/80">· {shippingMethod === 'express' ? 'Express' : 'Standard'}</span> : null}
          </dt>
          <dd className="font-medium tabular-nums text-ink">{shipping === 0 ? <span className="font-semibold text-ok">FREE</span> : formatINR(shipping)}</dd>
        </div>
        {typeof freeShippingGap === 'number' && freeShippingGap > 0 && shippingMethod !== 'express' && (
          <p className="rounded-xl bg-saffron/[0.08] px-3 py-2 text-xs leading-relaxed text-[#8f3d14]">
            Add <span className="font-semibold">{formatINR(freeShippingGap)}</span> more for free standard delivery.
          </p>
        )}
        <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3.5">
          <dt className="font-display text-base font-bold text-ink">Total payable</dt>
          <dd className="font-display text-xl font-bold tabular-nums text-ink">{formatINR(total)}</dd>
        </div>
      </dl>
      <p className="mt-1.5 text-xs text-muted">Inclusive of all taxes. No charges are added at payment.</p>

      {hasGst && (
        <details className="group mt-4 rounded-xl border border-line bg-raised/60 px-3.5 py-3 text-xs">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium text-ink/80 [&::-webkit-details-marker]:hidden">
            <span>
              GST included in total <span className="text-muted">({formatINR(gstTotal)})</span>
            </span>
            <span className="text-muted transition-transform group-open:rotate-180" aria-hidden="true">
              ▾
            </span>
          </summary>
          <table className="mt-2.5 w-full text-left text-[11.5px]">
            <thead>
              <tr className="text-muted">
                <th scope="col" className="pb-1.5 font-medium">Rate</th>
                <th scope="col" className="pb-1.5 text-right font-medium">Taxable value</th>
                <th scope="col" className="pb-1.5 text-right font-medium">GST</th>
              </tr>
            </thead>
            <tbody>
              {gstBreakdown.map((b) => (
                <tr key={b.rate} className="border-t border-line/70">
                  <td className="py-1.5 font-medium text-ink">{b.rate}%</td>
                  <td className="py-1.5 text-right tabular-nums text-muted">{formatINR(b.taxable)}</td>
                  <td className="py-1.5 text-right tabular-nums text-muted">{formatINR(b.tax)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Prices are GST-inclusive; the tax above is extracted from the selling price at each item&apos;s GST rate (shipping at 18%).
          </p>
        </details>
      )}

      {footer && <div className="mt-5">{footer}</div>}
    </section>
  );
}
