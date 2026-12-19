import { useEffect } from 'react';

const setMeta = (attr: 'name' | 'property', key: string, content: string) => {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
};

/** Lightweight per-route SEO helper: title, description, Open Graph and Twitter tags. */
export function Seo({
  title,
  description,
  image,
  type = 'website',
}: {
  title: string;
  description?: string;
  image?: string;
  type?: 'website' | 'product' | 'article';
}) {
  useEffect(() => {
    const full = title.includes('ShopZone') ? title : `${title} | ShopZone`;
    document.title = full;
    setMeta('property', 'og:title', full);
    setMeta('name', 'twitter:title', full);
    setMeta('property', 'og:type', type === 'product' ? 'product' : type);
    if (description) {
      setMeta('name', 'description', description);
      setMeta('property', 'og:description', description);
      setMeta('name', 'twitter:description', description);
    }
    if (image) {
      const abs = image.startsWith('http') ? image : `${window.location.origin}${image}`;
      setMeta('property', 'og:image', abs);
      setMeta('name', 'twitter:image', abs);
    }
  }, [title, description, image, type]);
  return null;
}
