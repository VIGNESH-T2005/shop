import clsx from 'clsx';
import { MinusIcon, PlusIcon } from './Icons';

export function QtyStepper({
  value,
  onChange,
  min = 1,
  max = 99,
  label = 'Quantity',
  size = 'md',
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  label?: string;
  size?: 'sm' | 'md';
}) {
  const btn = clsx(
    'flex items-center justify-center text-ink transition-colors hover:text-maroon disabled:cursor-not-allowed disabled:opacity-35',
    size === 'sm' ? 'h-8 w-8' : 'h-10 w-10',
  );
  return (
    <div
      className={clsx('inline-flex items-center rounded-full border border-line bg-surface', size === 'sm' ? 'h-8' : 'h-10')}
      role="group"
      aria-label={label}
    >
      <button type="button" aria-label="Decrease quantity" disabled={value <= min} onClick={() => onChange(value - 1)} className={btn}>
        <MinusIcon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      </button>
      <span className={clsx('text-center text-sm font-semibold tabular-nums', size === 'sm' ? 'w-7' : 'w-9')} aria-live="polite">
        {value}
      </span>
      <button type="button" aria-label="Increase quantity" disabled={value >= max} onClick={() => onChange(value + 1)} className={btn}>
        <PlusIcon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      </button>
    </div>
  );
}
