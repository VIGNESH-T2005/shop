import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { formatINR } from '../lib/format';
import type { SuggestItem } from '../types';
import { ArrowRightIcon, CloseIcon, SearchIcon } from './Icons';
import { ProductImage } from './ProductImage';
import { Spinner } from './StateViews';

/** Header search with debounced product suggestions and full keyboard support. */
export function SearchBar({ className, autoFocus = false, onSubmitted }: { className?: string; autoFocus?: boolean; onSubmitted?: () => void }) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const nav = useNavigate();
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 180);
    return () => clearTimeout(t);
  }, [q]);

  const { data: suggestions = [], isFetching } = useQuery({
    queryKey: ['suggest', debounced],
    queryFn: () => api<SuggestItem[]>(`/products/suggest?q=${encodeURIComponent(debounced)}&limit=6`),
    enabled: debounced.length >= 2,
    staleTime: 30_000,
  });

  useEffect(() => setActive(-1), [suggestions, debounced]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, []);

  const term = q.trim();
  const showPanel = open && term.length >= 2;

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!term) return;
    setOpen(false);
    inputRef.current?.blur();
    onSubmitted?.();
    nav(`/search?q=${encodeURIComponent(term)}`);
  };

  const choose = (item: SuggestItem) => {
    setOpen(false);
    setQ('');
    setDebounced('');
    onSubmitted?.();
    nav(`/product/${item.slug}`);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setOpen(false);
      setActive(-1);
      return;
    }
    if (!showPanel) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (suggestions.length) setActive((i) => (i + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (suggestions.length) setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === 'Enter' && active >= 0 && suggestions[active]) {
      e.preventDefault();
      choose(suggestions[active]);
    }
  };

  const listId = 'search-suggestions';
  const activeId = active >= 0 && suggestions[active] ? `suggestion-${suggestions[active]._id}` : undefined;

  return (
    <div ref={wrapRef} className={clsx('relative w-full', className)}>
      <form role="search" onSubmit={submit} className="relative">
        <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-label="Search products"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          autoComplete="off"
          autoFocus={autoFocus}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            if (term.length >= 2) setOpen(true);
          }}
          onKeyDown={onKeyDown}
          placeholder="Search for products, brands and more"
          className="input h-11 rounded-full border-line bg-raised/70 py-2.5 pl-11 pr-20 text-[13.5px] transition-all placeholder:text-muted/80 focus:bg-surface sm:text-sm [&::-webkit-search-cancel-button]:hidden"
        />
        <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
          {q && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQ('');
                setDebounced('');
                setOpen(false);
                inputRef.current?.focus();
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-ink/5 hover:text-ink"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          )}
          <button
            type="submit"
            aria-label="Search"
            className="flex h-8 items-center gap-1 rounded-full bg-maroon px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#61122a]"
          >
            <SearchIcon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Search</span>
          </button>
        </div>
      </form>

      {showPanel && (
        <div className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-line bg-surface shadow-lift animate-fade-up">
          <ul id={listId} role="listbox" aria-label="Product suggestions" className="max-h-[70vh] overflow-y-auto p-2">
            {isFetching && suggestions.length === 0 ? (
              <li className="flex items-center gap-2 px-3 py-4 text-sm text-muted">
                <Spinner className="h-4 w-4 text-maroon" /> Searching the catalogue…
              </li>
            ) : suggestions.length === 0 ? (
              <li className="px-3 py-4 text-sm text-muted">
                {isFetching ? 'Searching…' : <>No products match “{term}”. Try a brand, category or shorter keyword.</>}
              </li>
            ) : (
              suggestions.map((s, idx) => (
                <li key={s._id} id={`suggestion-${s._id}`} role="option" aria-selected={idx === active}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      choose(s);
                    }}
                    className={clsx(
                      'flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors',
                      idx === active ? 'bg-raised' : 'hover:bg-raised/70',
                    )}
                  >
                    <ProductImage src={s.images?.[0]} alt="" className="h-12 w-12 shrink-0 rounded-lg bg-raised object-cover" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{s.title}</span>
                      <span className="block truncate text-xs text-muted">
                        {s.brand}
                        {s.category ? ` · ${s.category.name}` : ''}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-semibold text-ink">{formatINR(s.price)}</span>
                      {(s.totalStock ?? 1) <= 0 && <span className="block text-[11px] font-medium text-danger">Out of stock</span>}
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
          {term.length >= 2 && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                submit();
              }}
              className="flex w-full items-center justify-between border-t border-line bg-raised/50 px-4 py-2.5 text-xs font-semibold text-maroon transition-colors hover:bg-raised"
            >
              <span>See all results for “{term}”</span>
              <ArrowRightIcon className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
