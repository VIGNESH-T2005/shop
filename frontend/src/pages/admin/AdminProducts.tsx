import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Drawer } from '../../components/Drawer';
import { BagIcon, ChevronLeftIcon, ChevronRightIcon, PencilIcon, PlusIcon, SearchIcon, TrashIcon, UploadIcon } from '../../components/Icons';
import { ProductImage } from '../../components/ProductImage';
import { Seo } from '../../components/Seo';
import { Skeleton } from '../../components/Skeleton';
import { EmptyState, ErrorState, Spinner } from '../../components/StateViews';
import { api, apiList, ApiError, qs } from '../../lib/api';
import { formatINR, paiseToRupees, rupeesToPaise } from '../../lib/format';
import { toast } from '../../store/ui';
import type { Category, Meta, Product } from '../../types';

const PAGE_SIZE = 12;
const GST_RATES = [0, 5, 12, 18, 28];

function errorText(e: unknown) {
  if (e instanceof ApiError) {
    if (e.details?.length) return e.details.map((d) => `${d.path.replace(/^\//, '') || 'field'}: ${d.message}`).join(' · ');
    return e.message;
  }
  return (e as Error)?.message || 'Something went wrong.';
}

/* -------------------------------- Form state ------------------------------- */

interface VariantRow {
  sku: string;
  size: string;
  color: string;
  stock: string;
}
interface SpecRow {
  label: string;
  value: string;
}
interface FormState {
  id?: string;
  title: string;
  description: string;
  brand: string;
  category: string;
  subcategory: string;
  price: string;
  compareAtPrice: string;
  gstRate: string;
  hsnCode: string;
  returnDays: string;
  tags: string;
  images: string;
  isActive: boolean;
  isFeatured: boolean;
  isTrending: boolean;
  isBestseller: boolean;
  isNewArrival: boolean;
  variants: VariantRow[];
  specs: SpecRow[];
}

const blankForm = (category = '', defaults?: Partial<FormState>): FormState => ({
  title: '',
  description: '',
  brand: '',
  category,
  subcategory: '',
  price: '',
  compareAtPrice: '',
  gstRate: '18',
  hsnCode: '',
  returnDays: '7',
  tags: '',
  images: '',
  isActive: true,
  isFeatured: false,
  isTrending: false,
  isBestseller: false,
  isNewArrival: false,
  variants: [{ sku: '', size: '', color: '', stock: '10' }],
  specs: [],
  ...defaults,
});

function toForm(p: Product): FormState {
  const catId = typeof p.category === 'object' ? p.category?._id : (p.category ?? '');
  return {
    id: p._id,
    title: p.title,
    description: p.description ?? '',
    brand: p.brand,
    category: catId ?? '',
    subcategory: p.subcategory ?? '',
    price: paiseToRupees(p.price),
    compareAtPrice: paiseToRupees(p.compareAtPrice),
    gstRate: String(p.gstRate ?? 18),
    hsnCode: p.hsnCode ?? '',
    returnDays: String(p.returnDays ?? 7),
    tags: (p.tags ?? []).join(', '),
    images: (p.images ?? []).join('\n'),
    isActive: p.isActive !== false,
    isFeatured: Boolean(p.isFeatured),
    isTrending: Boolean(p.isTrending),
    isBestseller: Boolean(p.isBestseller),
    isNewArrival: Boolean(p.isNewArrival),
    variants: (p.variants ?? []).map((v) => ({ sku: v.sku, size: v.size ?? '', color: v.color ?? '', stock: String(v.stock) })),
    specs: (p.specs ?? []).map((s) => ({ label: s.label, value: s.value })),
  };
}

/* ------------------------------- Product form ------------------------------ */

function ProductDrawer({
  open,
  initial,
  categories,
  onClose,
}: {
  open: boolean;
  initial: FormState | null;
  categories: Category[];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [f, setF] = useState<FormState>(() => initial ?? blankForm(categories[0]?._id));
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setF(initial ?? blankForm(categories[0]?._id));
      setError('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((p) => ({ ...p, [k]: v }));

  const setVariant = (i: number, patch: Partial<VariantRow>) => setF((p) => ({ ...p, variants: p.variants.map((v, n) => (n === i ? { ...v, ...patch } : v)) }));
  const setSpec = (i: number, patch: Partial<SpecRow>) => setF((p) => ({ ...p, specs: p.specs.map((s, n) => (n === i ? { ...s, ...patch } : s)) }));

  const selectedCat = categories.find((c) => c._id === f.category);
  const imageList = f.images
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api<Product>(f.id ? `/admin/products/${f.id}` : '/admin/products', { method: f.id ? 'PUT' : 'POST', body }),
    onSuccess: (p) => {
      toast.success(f.id ? 'Product updated.' : `“${p.title}” created.`);
      void qc.invalidateQueries({ queryKey: ['admin-products'] });
      void qc.invalidateQueries({ queryKey: ['admin-stats'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['home'] });
      onClose();
    },
    onError: (e) => setError(errorText(e)),
  });

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      const form = new FormData();
      [...files].slice(0, 6).forEach((file) => form.append('images', file));
      const r = await api<{ urls: string[] }>('/admin/upload', { method: 'POST', form });
      setF((p) => ({ ...p, images: [...p.images.split('\n').map((s) => s.trim()).filter(Boolean), ...r.urls].join('\n') }));
      toast.success(`${r.urls.length} image${r.urls.length === 1 ? '' : 's'} uploaded.`);
    } catch (e) {
      toast.error((e as Error).message || 'Upload failed. Paste image URLs instead.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const title = f.title.trim();
    const description = f.description.trim();
    const brand = f.brand.trim();
    if (title.length < 2) return setError('Enter a product title (at least 2 characters).');
    if (description.length < 10) return setError('Enter a description of at least 10 characters.');
    if (!brand) return setError('Enter a brand name.');
    if (!f.category) return setError('Choose a category.');
    const price = rupeesToPaise(f.price);
    if (!Number.isFinite(price) || price < 1) return setError('Enter a valid selling price in rupees (e.g. 1299).');
    const compare = f.compareAtPrice.trim() ? rupeesToPaise(f.compareAtPrice) : null;
    if (compare !== null && (!Number.isFinite(compare) || compare! < 0)) return setError('Enter a valid MRP in rupees, or leave it blank.');
    if (compare && compare < price) return setError('MRP (compare-at price) should be higher than the selling price.');
    const variants = f.variants.map((v, i) => ({
      sku: v.sku.trim(),
      ...(v.size.trim() ? { size: v.size.trim() } : {}),
      ...(v.color.trim() ? { color: v.color.trim() } : {}),
      stock: Number(v.stock),
    }));
    if (!variants.length) return setError('Add at least one variant (SKU and stock).');
    for (const [i, v] of variants.entries()) {
      if (!v.sku) return setError(`Variant ${i + 1}: enter a SKU.`);
      if (!Number.isInteger(v.stock) || v.stock < 0) return setError(`Variant ${i + 1}: stock must be a whole number of 0 or more.`);
    }
    if (new Set(variants.map((v) => v.sku)).size !== variants.length) return setError('Each variant needs a unique SKU.');
    const specs = f.specs.map((s) => ({ label: s.label.trim(), value: s.value.trim() })).filter((s) => s.label || s.value);
    if (specs.some((s) => !s.label || !s.value)) return setError('Complete both label and value for every specification row, or remove the blank row.');
    const images = imageList.filter((src) => /^(\/images\/|https?:\/\/)/.test(src));
    if (images.length !== imageList.length) return setError('Image entries must be https URLs or paths starting with /images/.');
    const returnDays = Number(f.returnDays);
    if (!Number.isInteger(returnDays) || returnDays < 0 || returnDays > 30) return setError('Return window must be between 0 and 30 days.');

    const body = {
      title,
      description,
      price,
      compareAtPrice: compare,
      images,
      category: f.category,
      subcategory: f.subcategory.trim().toLowerCase(),
      brand,
      variants,
      specs,
      gstRate: Number(f.gstRate),
      ...(f.hsnCode.trim() ? { hsnCode: f.hsnCode.trim() } : {}),
      returnDays,
      tags: [...new Set(f.tags.split(',').map((t) => t.trim()).filter(Boolean))],
      isActive: f.isActive,
      isFeatured: f.isFeatured,
      isTrending: f.isTrending,
      isBestseller: f.isBestseller,
      isNewArrival: f.isNewArrival,
    };
    save.mutate(body);
  };

  return (
    <Drawer open={open} onClose={onClose} title={f.id ? 'Edit product' : 'New product'} subtitle={f.id ? 'Update catalogue details, stock and pricing' : 'Add a product to the ShopZone catalogue'} width="max-w-4xl">
      <form onSubmit={submit} className="space-y-6" noValidate>
        {error && (
          <p className="rounded-xl border border-danger/25 bg-danger/[0.05] px-4 py-3 text-sm font-medium text-danger" role="alert">
            {error}
          </p>
        )}

        {/* Basics */}
        <section className="space-y-4">
          <h3 className="font-display text-base font-bold text-ink">Basics</h3>
          <div>
            <label htmlFor="pf-title" className="label">Product title</label>
            <input id="pf-title" className="input" value={f.title} onChange={(e) => set('title', e.target.value)} maxLength={160} placeholder="e.g. Handwoven Cotton Kurta" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pf-brand" className="label">Brand</label>
              <input id="pf-brand" className="input" value={f.brand} onChange={(e) => set('brand', e.target.value)} maxLength={80} placeholder="e.g. FabIndia" />
            </div>
            <div>
              <label htmlFor="pf-category" className="label">Category</label>
              <select id="pf-category" className="input" value={f.category} onChange={(e) => { set('category', e.target.value); set('subcategory', ''); }}>
                <option value="">Choose a category…</option>
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}{c.isActive ? '' : ' (hidden)'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pf-subcategory" className="label">Subcategory slug</label>
              {selectedCat?.subcategories?.length ? (
                <select id="pf-subcategory" className="input" value={f.subcategory} onChange={(e) => set('subcategory', e.target.value)}>
                  <option value="">None / general</option>
                  {selectedCat.subcategories.map((s) => (
                    <option key={s.slug} value={s.slug}>
                      {s.name}
                    </option>
                  ))}
                  {f.subcategory && !selectedCat.subcategories.some((s) => s.slug === f.subcategory) && <option value={f.subcategory}>{f.subcategory}</option>}
                </select>
              ) : (
                <input id="pf-subcategory" className="input" value={f.subcategory} onChange={(e) => set('subcategory', e.target.value)} maxLength={60} placeholder="e.g. kurtas" />
              )}
            </div>
            <div>
              <label htmlFor="pf-tags" className="label">Tags <span className="font-normal text-muted">(comma separated)</span></label>
              <input id="pf-tags" className="input" value={f.tags} onChange={(e) => set('tags', e.target.value)} placeholder="cotton, festive, handloom" />
            </div>
          </div>
          <div>
            <label htmlFor="pf-description" className="label">Description</label>
            <textarea id="pf-description" className="input" rows={4} value={f.description} onChange={(e) => set('description', e.target.value)} maxLength={5000} placeholder="Describe the product, materials, care instructions and what makes it special." />
            <p className="mt-1 text-[11px] text-muted">{f.description.trim().length}/5000 characters · minimum 10</p>
          </div>
        </section>

        {/* Pricing */}
        <section className="space-y-4 border-t border-line pt-5">
          <h3 className="font-display text-base font-bold text-ink">Pricing, tax &amp; returns</h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="pf-price" className="label">Selling price (₹, GST incl.)</label>
              <input id="pf-price" className="input" inputMode="decimal" value={f.price} onChange={(e) => set('price', e.target.value)} placeholder="1299" />
            </div>
            <div>
              <label htmlFor="pf-mrp" className="label">MRP / compare-at (₹) <span className="font-normal text-muted">(optional)</span></label>
              <input id="pf-mrp" className="input" inputMode="decimal" value={f.compareAtPrice} onChange={(e) => set('compareAtPrice', e.target.value)} placeholder="1999" />
            </div>
            <div>
              <label htmlFor="pf-gst" className="label">GST rate</label>
              <select id="pf-gst" className="input" value={f.gstRate} onChange={(e) => set('gstRate', e.target.value)}>
                {GST_RATES.map((r) => (
                  <option key={r} value={r}>
                    {r}% GST
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pf-hsn" className="label">HSN code <span className="font-normal text-muted">(optional)</span></label>
              <input id="pf-hsn" className="input" value={f.hsnCode} onChange={(e) => set('hsnCode', e.target.value)} maxLength={12} placeholder="e.g. 6109" />
            </div>
            <div>
              <label htmlFor="pf-returns" className="label">Return window (days)</label>
              <input id="pf-returns" className="input" type="number" min={0} max={30} value={f.returnDays} onChange={(e) => set('returnDays', e.target.value)} />
            </div>
            {(() => {
              const p = rupeesToPaise(f.price);
              const m = f.compareAtPrice.trim() ? rupeesToPaise(f.compareAtPrice) : NaN;
              if (!Number.isFinite(p) || !Number.isFinite(m) || m <= p || p <= 0) return null;
              return (
                <p className="self-end pb-2.5 text-xs text-muted">
                  Discount: <span className="font-semibold text-ok">{Math.round((1 - p / m) * 100)}% off</span>
                </p>
              );
            })()}
          </div>
          <p className="text-[11px] leading-relaxed text-muted">Prices are entered in whole rupees and stored as integer paise. GST is included in the selling price and extracted at the selected rate.</p>
        </section>

        {/* Images */}
        <section className="space-y-3 border-t border-line pt-5">
          <h3 className="font-display text-base font-bold text-ink">Images</h3>
          <div className="flex flex-wrap items-center gap-2.5">
            <input ref={fileRef} id="pf-upload" type="file" accept="image/*" multiple className="sr-only" onChange={(e) => void upload(e.target.files)} />
            <label htmlFor="pf-upload" className={clsx('btn-outline btn-sm cursor-pointer', uploading && 'pointer-events-none opacity-60')} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') fileRef.current?.click(); }}>
              {uploading ? <Spinner className="h-3.5 w-3.5" /> : <UploadIcon className="h-3.5 w-3.5" />}
              {uploading ? 'Uploading…' : 'Upload images'}
            </label>
            <span className="text-[11px] text-muted">Up to 6 at once (needs Cloudinary on the server). You can also paste URLs below.</span>
          </div>
          <div>
            <label htmlFor="pf-images" className="label">Image URLs or paths <span className="font-normal text-muted">(one per line, first is the cover)</span></label>
            <textarea
              id="pf-images"
              className="input font-mono text-xs"
              rows={3}
              value={f.images}
              onChange={(e) => set('images', e.target.value)}
              placeholder={'/images/products/my-product/01.webp\nhttps://example.com/photo.jpg'}
            />
          </div>
          {imageList.length > 0 && (
            <div className="flex flex-wrap gap-2.5">
              {imageList.map((src, i) => (
                <div key={`${src}-${i}`} className="relative h-20 w-16 overflow-hidden rounded-xl border border-line bg-raised">
                  <ProductImage src={src} alt={`Image ${i + 1} preview`} className="h-full w-full object-cover" />
                  {i === 0 && <span className="absolute left-1 top-1 rounded bg-maroon px-1.5 py-0.5 text-[9px] font-semibold text-white">Cover</span>}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Variants */}
        <section className="space-y-3 border-t border-line pt-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-ink">Variants &amp; stock</h3>
              <p className="mt-0.5 text-[11px] text-muted">Every product needs at least one variant. Stock is tracked per SKU.</p>
            </div>
            <button type="button" className="btn-soft btn-sm" onClick={() => set('variants', [...f.variants, { sku: '', size: '', color: '', stock: '0' }])}>
              <PlusIcon className="h-3.5 w-3.5" /> Add variant
            </button>
          </div>
          <div className="space-y-2.5">
            {f.variants.map((v, i) => (
              <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-[1.6fr_1fr_1fr_90px_auto]">
                <input className="admin-input" placeholder="SKU (required)" aria-label={`Variant ${i + 1} SKU`} value={v.sku} onChange={(e) => setVariant(i, { sku: e.target.value })} maxLength={64} />
                <input className="admin-input" placeholder="Size (optional)" aria-label={`Variant ${i + 1} size`} value={v.size} onChange={(e) => setVariant(i, { size: e.target.value })} maxLength={40} />
                <input className="admin-input" placeholder="Colour (optional)" aria-label={`Variant ${i + 1} colour`} value={v.color} onChange={(e) => setVariant(i, { color: e.target.value })} maxLength={40} />
                <input className="admin-input" type="number" min={0} placeholder="Stock" aria-label={`Variant ${i + 1} stock`} value={v.stock} onChange={(e) => setVariant(i, { stock: e.target.value })} />
                <button
                  type="button"
                  className="flex h-9 w-9 items-center justify-center justify-self-center rounded-full text-muted transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-35"
                  disabled={f.variants.length === 1}
                  onClick={() => set('variants', f.variants.filter((_, n) => n !== i))}
                  aria-label={`Remove variant ${i + 1}`}
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Specs */}
        <section className="space-y-3 border-t border-line pt-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-ink">Specifications</h3>
              <p className="mt-0.5 text-[11px] text-muted">Shown as a details table on the product page.</p>
            </div>
            <button type="button" className="btn-soft btn-sm" onClick={() => set('specs', [...f.specs, { label: '', value: '' }])}>
              <PlusIcon className="h-3.5 w-3.5" /> Add row
            </button>
          </div>
          {f.specs.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line bg-raised/40 px-3.5 py-3 text-xs text-muted">No specifications yet. Add rows like “Material — Cotton” or “Warranty — 1 year”.</p>
          ) : (
            <div className="space-y-2.5">
              {f.specs.map((s, i) => (
                <div key={i} className="grid grid-cols-[1fr_1.6fr_auto] gap-2">
                  <input className="admin-input" placeholder="Label" aria-label={`Spec ${i + 1} label`} value={s.label} onChange={(e) => setSpec(i, { label: e.target.value })} maxLength={60} />
                  <input className="admin-input" placeholder="Value" aria-label={`Spec ${i + 1} value`} value={s.value} onChange={(e) => setSpec(i, { value: e.target.value })} maxLength={240} />
                  <button
                    type="button"
                    className="flex h-9 w-9 items-center justify-center justify-self-center rounded-full text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                    onClick={() => set('specs', f.specs.filter((_, n) => n !== i))}
                    aria-label={`Remove spec ${i + 1}`}
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Flags */}
        <section className="space-y-3 border-t border-line pt-5">
          <h3 className="font-display text-base font-bold text-ink">Visibility &amp; merchandising</h3>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ['isActive', 'Visible in the store'],
                ['isFeatured', 'Featured'],
                ['isTrending', 'Trending now'],
                ['isBestseller', 'Best seller'],
                ['isNewArrival', 'New arrival'],
              ] as [keyof Pick<FormState, 'isActive' | 'isFeatured' | 'isTrending' | 'isBestseller' | 'isNewArrival'>, string][]
            ).map(([key, label]) => (
              <label key={key} className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink has-[:checked]:border-maroon/40 has-[:checked]:bg-maroon/[0.03]">
                <input type="checkbox" className="h-4 w-4 rounded border-line accent-[#7B1835]" checked={f[key]} onChange={(e) => set(key, e.target.checked)} />
                {label}
              </label>
            ))}
          </div>
        </section>

        <div className="sticky bottom-0 -mx-5 flex flex-wrap items-center justify-end gap-2.5 border-t border-line bg-bg/95 px-5 py-4 backdrop-blur sm:-mx-6 sm:px-6">
          <button type="button" className="btn-ghost" onClick={onClose} disabled={save.isPending}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={save.isPending}>
            {save.isPending && <Spinner className="h-4 w-4" />}
            {f.id ? 'Save changes' : 'Create product'}
          </button>
        </div>
      </form>
    </Drawer>
  );
}

/* ---------------------------------- Page ---------------------------------- */

export default function AdminProducts() {
  const qc = useQueryClient();
  const [sp, setSp] = useSearchParams();
  const page = Math.max(1, Number(sp.get('page')) || 1);
  const q = sp.get('q') ?? '';
  const [search, setSearch] = useState(q);
  const [editing, setEditing] = useState<FormState | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  useEffect(() => setSearch(q), [q]);

  const cats = useQuery({ queryKey: ['admin-categories'], queryFn: () => api<Category[]>('/admin/categories'), staleTime: 60_000 });
  const params = { page, limit: PAGE_SIZE, q: q || undefined };
  const list = useQuery({
    queryKey: ['admin-products', params],
    queryFn: () => apiList<Product>(`/admin/products${qs(params)}`),
    placeholderData: (prev) => prev,
  });
  const products = list.data?.items ?? [];
  const meta: Meta = list.data?.meta ?? { page, limit: PAGE_SIZE, total: 0, pages: 1 };

  const updateParam = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === '') next.delete(k);
      else next.set(k, v);
    }
    if (!('page' in patch)) next.delete('page');
    setSp(next, { replace: true });
  };

  const del = useMutation({
    mutationFn: (id: string) => api(`/admin/products/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Product deleted.');
      void qc.invalidateQueries({ queryKey: ['admin-products'] });
      void qc.invalidateQueries({ queryKey: ['admin-stats'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['home'] });
    },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => setDeletingId(''),
  });

  const openNew = () => {
    setEditing(blankForm(cats.data?.find((c) => c.isActive)?._id ?? cats.data?.[0]?._id ?? ''));
    setDrawerOpen(true);
  };
  const openEdit = (p: Product) => {
    setEditing(toForm(p));
    setDrawerOpen(true);
  };

  return (
    <div className="space-y-5">
      <Seo title="Admin Products | ShopZone" description="Manage the ShopZone catalogue." />

      <div className="card flex flex-wrap items-end gap-3 p-4 sm:p-5">
        <form
          className="relative min-w-[200px] flex-1 sm:max-w-xs"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            updateParam({ q: search.trim() || undefined });
          }}
        >
          <label htmlFor="admin-product-search" className="sr-only">
            Search products
          </label>
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input id="admin-product-search" type="search" className="input py-2 pl-9 text-[13px]" placeholder="Search title or brand" value={search} onChange={(e) => setSearch(e.target.value)} />
        </form>
        <p className="text-xs text-muted" aria-live="polite">
          {meta.total} product{meta.total === 1 ? '' : 's'} in catalogue
        </p>
        <button type="button" className="btn-primary btn-sm ml-auto" onClick={openNew} disabled={!cats.data}>
          <PlusIcon className="h-4 w-4" /> New product
        </button>
      </div>

      {list.isLoading ? (
        <div className="card space-y-3 p-5">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : list.isError ? (
        <ErrorState title="Could not load products" message={(list.error as Error)?.message} onRetry={() => void list.refetch()} />
      ) : products.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<BagIcon className="h-8 w-8" />}
            title={q ? 'No products match your search' : 'No products yet'}
            message={q ? 'Try a different title or brand.' : 'Create your first product to start selling.'}
            action={
              q ? (
                <button type="button" className="btn-outline btn-sm" onClick={() => updateParam({ q: undefined })}>
                  Clear search
                </button>
              ) : (
                <button type="button" className="btn-primary btn-sm" onClick={openNew}>
                  New product
                </button>
              )
            }
          />
        </div>
      ) : (
        <div className={clsx('card overflow-hidden transition-opacity', list.isFetching && 'opacity-70')}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left">
              <caption className="sr-only">Products</caption>
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-3">Product</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3 text-right">Price</th>
                  <th className="px-3 py-3 text-right">Stock</th>
                  <th className="px-3 py-3">Flags</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const cat = typeof p.category === 'object' ? p.category : null;
                  const low = p.totalStock <= 5;
                  return (
                    <tr key={p._id} className="transition-colors hover:bg-raised/40">
                      <td className="table-cell px-5">
                        <div className="flex items-center gap-3">
                          <span className="block h-12 w-10 shrink-0 overflow-hidden rounded-lg border border-line bg-raised">
                            <ProductImage src={p.images?.[0]} alt="" className="h-full w-full object-cover" />
                          </span>
                          <div className="min-w-0">
                            <p className="max-w-[240px] truncate text-[13px] font-semibold text-ink">{p.title}</p>
                            <p className="text-[11px] text-muted">
                              {p.brand} · {p.variants?.length ?? 0} variant{(p.variants?.length ?? 0) === 1 ? '' : 's'} · {p.gstRate ?? 18}% GST
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="table-cell px-3 text-[12.5px] text-ink/80">{cat?.name ?? '—'}</td>
                      <td className="table-cell px-3 text-right">
                        <p className="font-semibold tabular-nums text-ink">{formatINR(p.price)}</p>
                        {p.compareAtPrice ? <p className="text-[11px] text-muted line-through">{formatINR(p.compareAtPrice)}</p> : null}
                      </td>
                      <td className="table-cell px-3 text-right">
                        <span className={clsx('font-semibold tabular-nums', low ? 'text-danger' : 'text-ink')}>{p.totalStock}</span>
                      </td>
                      <td className="table-cell px-3">
                        <div className="flex max-w-[140px] flex-wrap gap-1">
                          {p.isFeatured && <span className="badge bg-maroon/[0.08] text-maroon">Featured</span>}
                          {p.isTrending && <span className="badge bg-saffron/12 text-[#a84817]">Trending</span>}
                          {p.isBestseller && <span className="badge bg-gold/15 text-[#8a6100]">Bestseller</span>}
                          {p.isNewArrival && <span className="badge bg-ok/10 text-ok">New</span>}
                          {!p.isFeatured && !p.isTrending && !p.isBestseller && !p.isNewArrival && <span className="text-[11px] text-muted/70">—</span>}
                        </div>
                      </td>
                      <td className="table-cell px-3">
                        <span className={clsx('badge', p.isActive !== false ? 'bg-ok/10 text-ok' : 'bg-ink/[0.07] text-ink/60')}>{p.isActive !== false ? 'Live' : 'Hidden'}</span>
                      </td>
                      <td className="table-cell px-5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button type="button" className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-maroon/10 hover:text-maroon" onClick={() => openEdit(p)} aria-label={`Edit ${p.title}`} title="Edit">
                            <PencilIcon className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-40"
                            disabled={deletingId === p._id}
                            onClick={() => {
                              if (window.confirm(`Delete “${p.title}”? Its reviews will also be removed. This cannot be undone.`)) {
                                setDeletingId(p._id);
                                del.mutate(p._id);
                              }
                            }}
                            aria-label={`Delete ${p.title}`}
                            title="Delete"
                          >
                            {deletingId === p._id ? <Spinner className="h-3.5 w-3.5" /> : <TrashIcon className="h-4 w-4" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {meta.pages > 1 && (
        <nav className="flex items-center justify-center gap-3" aria-label="Products pagination">
          <button type="button" className="btn-outline btn-sm" disabled={page <= 1} onClick={() => updateParam({ page: String(page - 1) })}>
            <ChevronLeftIcon className="h-4 w-4" /> Previous
          </button>
          <span className="text-xs text-muted">
            Page {meta.page} of {meta.pages}
          </span>
          <button type="button" className="btn-outline btn-sm" disabled={page >= meta.pages} onClick={() => updateParam({ page: String(page + 1) })}>
            Next <ChevronRightIcon className="h-4 w-4" />
          </button>
        </nav>
      )}

      {drawerOpen && <ProductDrawer open={drawerOpen} initial={editing} categories={cats.data ?? []} onClose={() => setDrawerOpen(false)} />}
    </div>
  );
}
