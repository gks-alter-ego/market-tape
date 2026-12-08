// Netlify build: copies public/ to dist/ and merges data/briefings/*.json into dist/briefings.json.
import { cp, mkdir, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await cp(join(root, 'public'), dist, { recursive: true });

const dir = join(root, 'data', 'briefings');
const names = (await readdir(dir).catch(() => [])).filter((n) => /^[dw]-\d{4}-\d{2}-\d{2}\.json$/.test(n));
const briefings = [];
for (const n of names) {
  try {
    const v = JSON.parse(await readFile(join(dir, n), 'utf8'));
    if (v && typeof v === 'object' && (v.kind === 'daily' || v.kind === 'weekly') && v.date) {
      briefings.push({ ...v, id: n.replace(/\.json$/, '') });
    } else console.warn('skipped (wrong shape):', n);
  } catch (e) { console.warn('skipped (not valid JSON):', n); }
}
briefings.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
const out = { updatedAt: new Date().toISOString(), briefings: briefings.slice(0, 90) };
await writeFile(join(dist, 'briefings.json'), JSON.stringify(out));
console.log(`built ${out.briefings.length} briefings`);
