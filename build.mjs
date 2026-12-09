// Merges briefings/*.json into briefings.json (newest 90). Run after adding a briefing: node build.mjs
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = dirname(fileURLToPath(import.meta.url));
const dir = join(root, 'briefings');
const names = (await readdir(dir)).filter((n) => /^[dw]-\d{4}-\d{2}-\d{2}\.json$/.test(n));
const briefings = [];
let bad = 0;
for (const n of names) {
  try {
    const v = JSON.parse(await readFile(join(dir, n), 'utf8'));
    if (v && typeof v === 'object' && (v.kind === 'daily' || v.kind === 'weekly') && v.date) briefings.push({ ...v, id: n.replace(/\.json$/, '') });
    else { bad++; console.error('skipped (wrong shape):', n); }
  } catch { bad++; console.error('skipped (not valid JSON):', n); }
}
briefings.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
await writeFile(join(root, 'briefings.json'), JSON.stringify({ updatedAt: new Date().toISOString(), briefings: briefings.slice(0, 90) }));
console.log(`built ${Math.min(briefings.length, 90)} briefings` + (bad ? `, ${bad} skipped` : ''));
if (bad) process.exit(1);
