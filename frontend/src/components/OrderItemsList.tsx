import { formatINR } from '../lib/format';
import type { OrderItem } from '../types';
import { ProductImage } from './ProductImage';

/** Read-only list of order line items, shared by confirmation, order detail and admin panels. */
export function OrderItemsList({ items }: { items: OrderItem[] }) {
  return (
    <ul className="divide-y divide-line/70">
      {items.map((i) => {
        const productId = typeof i.product === 'string' ? i.product : (i.product as { _id?: string } | undefined)?._id;
        return (
          <li key={`${productId}:${i.sku}`} className="flex items-start gap-3.5 py-3.5 first:pt-0 last:pb-0">
            <span className="block h-16 w-14 shrink-0 overflow-hidden rounded-xl border border-line bg-raised">
              <ProductImage src={i.image} alt={i.title} className="h-full w-full object-cover" />
            </span>
            <div className="min-w-0 flex-1">
              {i.brand && <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">{i.brand}</p>}
              <p className="text-sm font-medium leading-snug text-ink">{i.title}</p>
              <p className="mt-0.5 text-xs text-muted">
                {i.variantLabel ? `${i.variantLabel} · ` : ''}Qty {i.qty}
                {i.gstRate !== undefined ? ` · ${i.gstRate}% GST incl.` : ''}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-semibold tabular-nums text-ink">{formatINR(i.unitPrice * i.qty)}</p>
              {i.qty > 1 && <p className="text-[11px] tabular-nums text-muted">{formatINR(i.unitPrice)} each</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
