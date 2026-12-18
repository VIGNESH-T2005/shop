/**
 * Downloads the product photography for the curated catalogue into
 * frontend/public/images/products/<slug>/NN.webp so the storefront never hotlinks
 * or depends on an external CDN at runtime.
 *
 *   node scripts/download-images.mjs
 *
 * Existing files are skipped, so it is safe to re-run.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'seeds', 'data', 'catalog.json'), 'utf8'));
const OUT_ROOT = path.join(__dirname, '..', '..', 'frontend', 'public', 'images', 'products');

async function main() {
  const res = await fetch('https://dummyjson.com/products?limit=200&select=id,images');
  if (!res.ok) throw new Error(`dummyjson responded ${res.status}`);
  const data = await res.json();
  const byId = new Map(data.products.map((p) => [p.id, p]));

  const jobs = [];
  for (const product of catalog.products) {
    const source = byId.get(product.seedId);
    if (!source) throw new Error(`Source product ${product.seedId} not found`);
    source.images.forEach((url, i) => {
      const ext = (url.split('.').pop() || 'webp').split('?')[0];
      const dest = path.join(OUT_ROOT, product.slug, `${String(i + 1).padStart(2, '0')}.${ext}`);
      jobs.push({ url, dest, expected: product.images[i] });
    });
  }

  let downloaded = 0;
  let skipped = 0;
  let failed = 0;
  const queue = [...jobs];
  const worker = async () => {
    for (;;) {
      const job = queue.shift();
      if (!job) return;
      const rel = '/' + path.relative(path.join(__dirname, '..', '..', 'frontend', 'public'), job.dest).replace(/\\/g, '/');
      if (job.expected !== rel) console.warn('path mismatch', job.expected, '!=', rel);
      if (fs.existsSync(job.dest) && fs.statSync(job.dest).size > 1000) {
        skipped++;
        continue;
      }
      try {
        const r = await fetch(job.url);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length < 500) throw new Error('suspiciously small file');
        fs.mkdirSync(path.dirname(job.dest), { recursive: true });
        fs.writeFileSync(job.dest, buf);
        downloaded++;
      } catch (e) {
        failed++;
        console.error('FAILED', job.url, e.message);
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  const totalBytes = jobs.reduce((n, j) => n + (fs.existsSync(j.dest) ? fs.statSync(j.dest).size : 0), 0);
  console.log(`Images: ${downloaded} downloaded, ${skipped} skipped, ${failed} failed · total ${(totalBytes / 1024 / 1024).toFixed(1)} MB`);
  if (failed) process.exit(1);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
