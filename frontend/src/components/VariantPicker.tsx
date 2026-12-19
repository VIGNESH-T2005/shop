import clsx from 'clsx';
import { variantLabel } from '../lib/format';
import type { Product } from '../types';

export function VariantPicker({
  product,
  value,
  onChange,
  label = 'Choose an option',
}: {
  product: Pick<Product, 'variants'>;
  value: string;
  onChange: (sku: string) => void;
  label?: string;
}) {
  const variants = product.variants ?? [];
  if (!variants.length) return null;
  const available = variants.filter((v) => v.stock > 0).length;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="text-[13px] font-semibold text-ink/80">{variants.length > 1 ? label : 'Option'}</span>
        {variants.length > 1 && (
          <span className="text-xs text-muted">
            {available > 0 ? `${available} of ${variants.length} in stock` : 'All options sold out'}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
        {variants.map((v) => {
          const text = variantLabel(v) || 'Standard';
          const active = v.sku === value;
          const soldOut = v.stock <= 0;
          return (
            <button
              key={v.sku}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={soldOut}
              onClick={() => onChange(v.sku)}
              className={clsx(
                'rounded-full border px-4 py-1.5 text-[13px] font-medium transition-colors',
                active
                  ? 'border-maroon bg-maroon text-white'
                  : 'border-line bg-surface text-ink hover:border-maroon/50 hover:text-maroon',
                soldOut && 'cursor-not-allowed border-line/60 bg-raised text-muted/50 line-through hover:border-line/60 hover:text-muted/50',
              )}
            >
              {text}
            </button>
          );
        })}
      </div>
    </div>
  );
}
