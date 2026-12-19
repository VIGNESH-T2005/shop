import clsx from 'clsx';

const Star = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9Z" />
  </svg>
);

/** Accessible star rating with fractional fill. */
export function Stars({
  value,
  count,
  size = 'sm',
  className,
}: {
  value: number;
  count?: number;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const star = size === 'lg' ? 'h-5 w-5' : size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  return (
    <span className={clsx('inline-flex items-center gap-1.5', className)}>
      <span className="relative inline-flex" role="img" aria-label={`${value.toFixed(1)} out of 5 stars`}>
        <span className="inline-flex text-line">
          {[0, 1, 2, 3, 4].map((i) => (
            <Star key={i} className={star} />
          ))}
        </span>
        <span className="absolute inset-0 inline-flex overflow-hidden text-gold" style={{ width: `${pct}%` }} aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <Star key={i} className={clsx(star, 'shrink-0')} />
          ))}
        </span>
      </span>
      {count !== undefined && (
        <span className="text-xs text-muted">
          <span className="font-semibold text-ink/80">{value.toFixed(1)}</span>
          {count > 0 ? ` (${count})` : ''}
        </span>
      )}
    </span>
  );
}

/** Interactive rating input for review forms. */
export function StarInput({ value, onChange, label = 'Your rating' }: { value: number; onChange: (v: number) => void; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          onClick={() => onChange(n)}
          className="rounded-md p-0.5 transition-transform hover:scale-110"
        >
          <Star className={clsx('h-6 w-6', n <= value ? 'text-gold' : 'text-line')} />
        </button>
      ))}
    </div>
  );
}
