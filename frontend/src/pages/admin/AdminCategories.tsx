import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Drawer } from '../../components/Drawer';
import { GridIcon, PencilIcon, PlusIcon, TrashIcon } from '../../components/Icons';
import { ProductImage } from '../../components/ProductImage';
import { Seo } from '../../components/Seo';
import { Skeleton } from '../../components/Skeleton';
import { EmptyState, ErrorState, Spinner } from '../../components/StateViews';
import { api, ApiError } from '../../lib/api';
import { toast } from '../../store/ui';
import type { Category } from '../../types';

function errorText(e: unknown) {
  if (e instanceof ApiError && e.details?.length) return e.details.map((d) => `${d.path.replace(/^\//, '') || 'field'}: ${d.message}`).join(' · ');
  return (e as Error)?.message || 'Something went wrong.';
}

interface SubRow {
  name: string;
  slug: string;
}
interface FormState {
  id?: string;
  name: string;
  description: string;
  image: string;
  sortOrder: string;
  isActive: boolean;
  subcategories: SubRow[];
}

const blank = (): FormState => ({ name: '', description: '', image: '', sortOrder: '0', isActive: true, subcategories: [] });

function CategoryDrawer({ open, initial, onClose }: { open: boolean; initial: FormState | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState<FormState>(initial ?? blank());
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setF(initial ?? blank());
      setError('');
    }
  }, [open, initial]);

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api<Category>(f.id ? `/admin/categories/${f.id}` : '/admin/categories', { method: f.id ? 'PUT' : 'POST', body }),
    onSuccess: () => {
      toast.success(f.id ? 'Category updated.' : 'Category created.');
      void qc.invalidateQueries({ queryKey: ['admin-categories'] });
      void qc.invalidateQueries({ queryKey: ['admin-products'] });
      void qc.invalidateQueries({ queryKey: ['categories'] });
      void qc.invalidateQueries({ queryKey: ['home'] });
      onClose();
    },
    onError: (e) => setError(errorText(e)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (f.name.trim().length < 2) return setError('Enter a category name (at least 2 characters).');
    const image = f.image.trim();
    if (image && !/^(\/images\/|https?:\/\/)/.test(image)) return setError('Image must be an https URL or a path starting with /images/.');
    const subs = f.subcategories.map((s) => ({ name: s.name.trim(), slug: s.slug.trim().toLowerCase() }));
    if (subs.some((s) => s.name.length < 2)) return setError('Every subcategory needs a name of at least 2 characters.');
    if (subs.some((s) => s.slug && !/^[a-z0-9-]+$/.test(s.slug))) return setError('Subcategory slugs can only use lowercase letters, numbers and dashes.');
    const names = subs.map((s) => s.name.toLowerCase());
    if (new Set(names).size !== names.length) return setError('Subcategory names must be unique within a category.');
    const sortOrder = Number(f.sortOrder);
    if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 999) return setError('Sort order must be a whole number between 0 and 999.');

    save.mutate({
      name: f.name.trim(),
      ...(f.description.trim() ? { description: f.description.trim() } : {}),
      image,
      subcategories: subs.map((s) => ({ name: s.name, ...(s.slug ? { slug: s.slug } : {}) })),
      sortOrder,
      isActive: f.isActive,
    });
  };

  const setSub = (i: number, patch: Partial<SubRow>) =>
    setF((p) => ({ ...p, subcategories: p.subcategories.map((s, n) => (n === i ? { ...s, ...patch } : s)) }));

  return (
    <Drawer open={open} onClose={onClose} title={f.id ? 'Edit category' : 'New category'} subtitle="Group products into shoppable departments" width="max-w-2xl">
      <form onSubmit={submit} className="space-y-5" noValidate>
        {error && (
          <p className="rounded-xl border border-danger/25 bg-danger/[0.05] px-4 py-3 text-sm font-medium text-danger" role="alert">
            {error}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="cf-name" className="label">Name</label>
            <input id="cf-name" className="input" value={f.name} onChange={(e) => setF((p) => ({ ...p, name: e.target.value }))} maxLength={80} placeholder="e.g. Home & Living" />
          </div>
          <div>
            <label htmlFor="cf-sort" className="label">Sort order</label>
            <input id="cf-sort" className="input" type="number" min={0} max={999} value={f.sortOrder} onChange={(e) => setF((p) => ({ ...p, sortOrder: e.target.value }))} />
          </div>
        </div>

        <div>
          <label htmlFor="cf-desc" className="label">Description <span className="font-normal text-muted">(optional)</span></label>
          <textarea id="cf-desc" className="input" rows={2} value={f.description} onChange={(e) => setF((p) => ({ ...p, description: e.target.value }))} maxLength={500} placeholder="Short line shown on category pages." />
        </div>

        <div>
          <label htmlFor="cf-image" className="label">Image URL or path <span className="font-normal text-muted">(optional)</span></label>
          <div className="flex items-start gap-3">
            <input id="cf-image" className="input" value={f.image} onChange={(e) => setF((p) => ({ ...p, image: e.target.value }))} placeholder="/images/categories/home-living.webp or https://…" />
            {f.image.trim() && (
              <span className="block h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-line bg-raised">
                <ProductImage src={f.image.trim()} alt="Category preview" className="h-full w-full object-cover" />
              </span>
            )}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="label !mb-0">Subcategories</span>
              <p className="text-[11px] text-muted">Optional slugs for filtering within the category. Leave slug blank to auto-generate.</p>
            </div>
            <button
              type="button"
              className="btn-soft btn-sm shrink-0"
              onClick={() => setF((p) => ({ ...p, subcategories: [...p.subcategories, { name: '', slug: '' }] }))}
            >
              <PlusIcon className="h-3.5 w-3.5" /> Add
            </button>
          </div>
          {f.subcategories.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-line bg-raised/40 px-3.5 py-3 text-xs text-muted">No subcategories yet.</p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {f.subcategories.map((s, i) => (
                <div key={i} className="grid grid-cols-[1.2fr_1fr_auto] gap-2">
                  <input className="admin-input" placeholder="Name (e.g. Kurtas)" aria-label={`Subcategory ${i + 1} name`} value={s.name} onChange={(e) => setSub(i, { name: e.target.value })} maxLength={80} />
                  <input className="admin-input" placeholder="slug (optional)" aria-label={`Subcategory ${i + 1} slug`} value={s.slug} onChange={(e) => setSub(i, { slug: e.target.value.toLowerCase() })} maxLength={60} />
                  <button
                    type="button"
                    className="flex h-9 w-9 items-center justify-center justify-self-center rounded-full text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                    onClick={() => setF((p) => ({ ...p, subcategories: p.subcategories.filter((_, n) => n !== i) }))}
                    aria-label={`Remove subcategory ${i + 1}`}
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <label className="flex w-fit cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink has-[:checked]:border-maroon/40 has-[:checked]:bg-maroon/[0.03]">
          <input type="checkbox" className="h-4 w-4 rounded border-line accent-[#7B1835]" checked={f.isActive} onChange={(e) => setF((p) => ({ ...p, isActive: e.target.checked }))} />
          Show this category in the store
        </label>

        <div className="flex items-center justify-end gap-2.5 border-t border-line pt-4">
          <button type="button" className="btn-ghost" onClick={onClose} disabled={save.isPending}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={save.isPending}>
            {save.isPending && <Spinner className="h-4 w-4" />}
            {f.id ? 'Save changes' : 'Create category'}
          </button>
        </div>
      </form>
    </Drawer>
  );
}

export default function AdminCategories() {
  const qc = useQueryClient();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<FormState | null>(null);
  const [deletingId, setDeletingId] = useState('');

  const q = useQuery({ queryKey: ['admin-categories'], queryFn: () => api<Category[]>('/admin/categories') });

  const del = useMutation({
    mutationFn: (id: string) => api(`/admin/categories/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Category deleted.');
      void qc.invalidateQueries({ queryKey: ['admin-categories'] });
      void qc.invalidateQueries({ queryKey: ['categories'] });
      void qc.invalidateQueries({ queryKey: ['home'] });
    },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => setDeletingId(''),
  });

  const cats = q.data ?? [];

  return (
    <div className="space-y-5">
      <Seo title="Admin Categories | ShopZone" description="Manage ShopZone categories." />

      <div className="card flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <p className="text-xs text-muted">
          {cats.length} categor{cats.length === 1 ? 'y' : 'ies'} · {cats.reduce((n, c) => n + (c.productCount ?? 0), 0)} live products assigned
        </p>
        <button
          type="button"
          className="btn-primary btn-sm ml-auto"
          onClick={() => {
            setEditing(blank());
            setDrawerOpen(true);
          }}
        >
          <PlusIcon className="h-4 w-4" /> New category
        </button>
      </div>

      {q.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-44 rounded-2xl" />
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState title="Could not load categories" message={(q.error as Error)?.message} onRetry={() => void q.refetch()} />
      ) : cats.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<GridIcon className="h-8 w-8" />}
            title="No categories yet"
            message="Create a category to start organising your products."
            action={
              <button type="button" className="btn-primary btn-sm" onClick={() => { setEditing(blank()); setDrawerOpen(true); }}>
                New category
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {cats.map((c) => (
            <article key={c._id} className="card flex gap-4 p-4 sm:p-5">
              <span className="block h-[72px] w-[72px] shrink-0 overflow-hidden rounded-2xl border border-line bg-raised">
                <ProductImage src={c.image} alt="" className="h-full w-full object-cover" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="flex flex-wrap items-center gap-2 font-display text-base font-bold text-ink">
                      {c.name}
                      {c.isActive ? (
                        <span className="badge bg-ok/10 text-ok">Live</span>
                      ) : (
                        <span className="badge bg-ink/[0.07] text-ink/60">Hidden</span>
                      )}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-muted">
                      <span className="font-mono">/{c.slug}</span> · Order {c.sortOrder ?? 0} · {c.productCount ?? 0} product{c.productCount === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-maroon/10 hover:text-maroon"
                      onClick={() => {
                        setEditing({
                          id: c._id,
                          name: c.name,
                          description: c.description ?? '',
                          image: c.image ?? '',
                          sortOrder: String(c.sortOrder ?? 0),
                          isActive: c.isActive,
                          subcategories: (c.subcategories ?? []).map((s) => ({ name: s.name, slug: s.slug })),
                        });
                        setDrawerOpen(true);
                      }}
                      aria-label={`Edit ${c.name}`}
                      title="Edit"
                    >
                      <PencilIcon className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-40"
                      disabled={deletingId === c._id}
                      onClick={() => {
                        if (window.confirm(`Delete the “${c.name}” category? Categories with products cannot be deleted.`)) {
                          setDeletingId(c._id);
                          del.mutate(c._id);
                        }
                      }}
                      aria-label={`Delete ${c.name}`}
                      title="Delete"
                    >
                      {deletingId === c._id ? <Spinner className="h-3.5 w-3.5" /> : <TrashIcon className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                {c.description && <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted">{c.description}</p>}
                {c.subcategories && c.subcategories.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {c.subcategories.slice(0, 6).map((s) => (
                      <span key={s.slug} className="chip !px-2.5 !py-0.5 !text-[11px]">
                        {s.name}
                      </span>
                    ))}
                    {c.subcategories.length > 6 && <span className="self-center text-[11px] text-muted">+{c.subcategories.length - 6} more</span>}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {drawerOpen && <CategoryDrawer open={drawerOpen} initial={editing} onClose={() => setDrawerOpen(false)} />}
    </div>
  );
}
