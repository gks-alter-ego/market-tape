// Builds briefings.json for the Market Tape app from briefings/*.json. Run after adding a briefing: node build.mjs
// Output keys:
//   briefings  newest 60 briefings in full (the app loads these at start)
//   index      every briefing ever made (id, kind, edition, date, headline, mood), newest first; older ones are
//              fetched one by one from briefings/<id>.json when someone picks an old date
//   events     a dated calendar timeline merged from every briefing (planned events, what actually happened)
//   earnings   earnings reports merged from every briefing (estimates, then actuals once reported)
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const dir = join(root, 'briefings');
const FULL = 60, PAST_DAYS = 60, AHEAD_DAYS = 45;

const names = (await readdir(dir)).filter((n) => /^[dw]-\d{4}-\d{2}-\d{2}\.json$/.test(n));
const all = [];
let bad = 0;
for (const n of names) {
  try {
    const v = JSON.parse(await readFile(join(dir, n), 'utf8'));
    if (v && typeof v === 'object' && (v.kind === 'daily' || v.kind === 'weekly') && /^\d{4}-\d{2}-\d{2}$/.test(v.date || '')) all.push({ ...v, id: n.replace(/\.json$/, '') });
    else { bad++; console.error('skipped (wrong shape):', n); }
  } catch { bad++; console.error('skipped (not valid JSON):', n); }
}
// Newest first; on the same date the weekly comes after the daily.
const newestFirst = (a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.kind === b.kind ? 0 : a.kind === 'weekly' ? 1 : -1);
all.sort(newestFirst);

// ---------- dates ----------
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const DAY_OFFSET = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const str = (v, max = 400) => (typeof v === 'string' ? v.trim().slice(0, max) : typeof v === 'number' ? String(v) : '');
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
const time = (v) => { const t = str(v, 10); return /^\d{1,2}:\d{2}$/.test(t) && t !== '00:00' ? t.padStart(5, '0') : ''; };

// ---------- fuzzy matching of event names ----------
const PHRASES = [['european central bank', 'ecb'], ['bank of canada', 'boc'], ['bank of japan', 'boj'], ['bank of england', 'boe'],
  ['reserve bank of australia', 'rba'], ['reserve bank of new zealand', 'rbnz'], ['swiss national bank', 'snb'], ['federal reserve', 'fed'],
  ['people of china', 'pboc'], ['central bank of the republic of turkey', 'cbrt'], ['federal open market committee', 'fomc']];
const ALIAS = { boc: 'canada', boj: 'japan', boe: 'england', rba: 'australia', rbnz: 'zealand', snb: 'swiss', switzerland: 'swiss', fomc: 'fed', federal: 'fed', ecb: 'ecb', pboc: 'china', cbrt: 'turkey', turkish: 'turkey', canadian: 'canada', japanese: 'japan', australian: 'australia' };
const MONTHS = { january: 'jan', february: 'feb', march: 'mar', april: 'apr', june: 'jun', july: 'jul', august: 'aug', september: 'sep', sept: 'sep', october: 'oct', november: 'nov', december: 'dec' };
const GENERIC = new Set(('rate rates decision decisions announcement announcements policy meeting meetings data report reports release releases final prelim ' +
  'preliminary estimate est speaks speak speech remarks testimony earnings results result index the and for with after before close open weekly monthly ' +
  'bank central reserve annual expected exp approximate approx time unconfirmed confirmed due plus from into amid its their this that are was were will may hold hike cut ' +
  'cuts hikes bps survey flash first second third quarter outlook statement minutes').split(' '));
function tokens(text) {
  const out = new Set();
  let t = String(text).toLowerCase().replace(/[’']s\b/g, '');
  for (const [long, short] of PHRASES) t = t.split(long).join(short);
  for (let w of t.split(/[^a-z0-9]+/)) {
    if (!w || /\d/.test(w)) continue;
    w = MONTHS[w] || ALIAS[w] || w;
    if (w.length < 3 || GENERIC.has(w)) continue;
    out.add(w);
  }
  return out;
}
const minutes = (t) => (t ? +t.slice(0, 2) * 60 + +t.slice(3) : null);
function same(a, b) {
  if (a.date !== b.date) return false;
  const ta = minutes(a.time), tb = minutes(b.time);
  if (ta !== null && tb !== null && Math.abs(ta - tb) > 20) return false;
  const A = a.tok, B = b.tok;
  if (!A.size || !B.size) return false;
  let shared = 0;
  for (const w of A) if (B.has(w)) shared++;
  return shared >= 1 && shared / Math.min(A.size, B.size) >= 0.5;
}

// ---------- timeline ----------
const events = [];
function put(e) {
  e.tok = tokens(e.event);
  const hit = events.find((x) => same(x, e));
  if (!hit) { events.push(e); return; }
  // Newer briefings are processed later and know more, so they win; an outcome is never lost.
  for (const k of ['event', 'time', 'note', 'importance', 'src', 'tok']) if (e[k] !== '' && e[k] != null && (k !== 'tok' || e.tok.size)) hit[k] = e[k];
  if (e.outcome) hit.outcome = e.outcome;
}
for (const b of [...all].reverse()) { // oldest first
  const crypto = b.edition === 'crypto';
  for (const c of Array.isArray(b.calendar) ? b.calendar : []) {
    if (!c || !str(c.event)) continue;
    let date = b.date;
    if (isDate(c.date)) date = c.date;
    else if (b.kind === 'weekly' && c.day && str(c.day).slice(0, 3).toLowerCase() in DAY_OFFSET) date = addDays(b.date, DAY_OFFSET[str(c.day).slice(0, 3).toLowerCase()]);
    put({ date, time: time(c.time), event: str(c.event, 200), importance: Math.min(3, Math.max(1, num(c.importance) || 1)), note: str(c.note, 200), outcome: '', crypto, src: b.id });
  }
  for (const c of Array.isArray(b.upcoming) ? b.upcoming : []) {
    if (!c || !str(c.event) || !isDate(c.date)) continue;
    put({ date: c.date, time: time(c.time), event: str(c.event, 200), importance: Math.min(3, Math.max(1, num(c.importance) || 1)), note: str(c.note, 200), outcome: '', crypto, src: b.id });
  }
  for (const r of Array.isArray(b.recap) ? b.recap : []) {
    if (!r || !str(r.event) || !isDate(r.date) || !str(r.outcome)) continue;
    const e = { date: r.date, time: '', event: str(r.event, 200), importance: 2, note: '', outcome: str(r.outcome, 300), crypto, src: b.id };
    e.tok = tokens(e.event);
    const hit = events.find((x) => same(x, e));
    if (hit) hit.outcome = e.outcome; else events.push(e);
  }
}
const latest = all.length ? all[0].date : new Date().toISOString().slice(0, 10);
const from = addDays(latest, -PAST_DAYS), to = addDays(latest, AHEAD_DAYS);
const timeline = events
  .filter((e) => e.date >= from && e.date <= to)
  .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : (a.time || '99') < (b.time || '99') ? -1 : (a.time || '99') > (b.time || '99') ? 1 : b.importance - a.importance))
  .map(({ tok, ...e }) => e);

// ---------- earnings ----------
const reports = new Map();
for (const b of [...all].reverse()) {
  for (const r of Array.isArray(b.earnings) ? b.earnings : []) {
    if (!r || !str(r.company) || !isDate(r.date)) continue;
    const ticker = str(r.ticker, 12).toUpperCase().replace(/[^A-Z0-9.\-]/g, '');
    const key = (ticker || str(r.company).toLowerCase()) + '|' + r.date;
    const prev = reports.get(key) || {};
    const done = (x) => !!(str(x.epsActual) || str(x.revActual) || ['beat', 'miss', 'inline'].includes(str(x.result).toLowerCase()));
    // A newer briefing normally wins, but one without results only fills gaps in an entry that already has results.
    const fillOnly = done(prev) && !done(r);
    const next = { ...prev, date: r.date, company: prev.company && fillOnly ? prev.company : str(r.company, 80), ticker: prev.ticker && fillOnly ? prev.ticker : ticker, src: fillOnly && prev.src ? prev.src : b.id };
    for (const k of ['time', 'epsEst', 'revEst', 'epsActual', 'revActual', 'note']) if (str(r[k]) && !(fillOnly && next[k])) next[k] = str(r[k], k === 'note' ? 240 : 24);
    const result = str(r.result, 10).toLowerCase();
    if (['beat', 'miss', 'inline'].includes(result)) next.result = result;
    if (num(r.move) !== null && !(fillOnly && typeof next.move === 'number')) next.move = num(r.move);
    reports.set(key, next);
  }
}
const earnings = [...reports.values()].filter((r) => r.date >= from && r.date <= to).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.company.localeCompare(b.company)));

// ---------- write ----------
const index = all.map((b) => ({ id: b.id, kind: b.kind, ...(b.edition ? { edition: b.edition } : {}), date: b.date, headline: str(b.headline, 160), mood: str(b.mood, 10) }));
const out = { updatedAt: new Date().toISOString(), briefings: all.slice(0, FULL), index, events: timeline, earnings };
await writeFile(join(root, 'briefings.json'), JSON.stringify(out));
console.log(`built ${Math.min(all.length, FULL)} briefings, index ${index.length}, ${timeline.length} events, ${earnings.length} earnings` + (bad ? `, ${bad} skipped` : ''));
if (bad) process.exit(1);
