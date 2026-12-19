import clsx from 'clsx';
import { AlertIcon, CheckIcon, CloseIcon, InfoIcon } from './Icons';
import { useUI } from '../store/ui';

export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismiss);
  return (
    <div className="no-print pointer-events-none fixed inset-x-0 bottom-4 z-[80] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-6 sm:items-end" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.kind === 'error' ? 'alert' : 'status'}
          className={clsx(
            'pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border bg-surface px-4 py-3 text-sm shadow-lift animate-fade-up',
            t.kind === 'error' && 'border-danger/30',
            t.kind === 'success' && 'border-ok/30',
            t.kind === 'info' && 'border-line',
          )}
        >
          <span
            className={clsx(
              'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
              t.kind === 'success' && 'bg-ok/10 text-ok',
              t.kind === 'error' && 'bg-danger/10 text-danger',
              t.kind === 'info' && 'bg-maroon/10 text-maroon',
            )}
            aria-hidden="true"
          >
            {t.kind === 'success' ? <CheckIcon className="h-3.5 w-3.5" /> : t.kind === 'error' ? <AlertIcon className="h-3.5 w-3.5" /> : <InfoIcon className="h-3.5 w-3.5" />}
          </span>
          <p className="flex-1 pt-0.5 text-ink">{t.message}</p>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            className="-mr-1 rounded-full p-1 text-muted transition-colors hover:bg-ink/5 hover:text-ink"
            aria-label="Dismiss notification"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
