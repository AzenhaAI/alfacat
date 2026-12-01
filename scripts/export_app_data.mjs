// Export the app-facing JSON endpoints to public/data/, so the Flutter client
// (alfacat_app) can read the same numbers the site renders. Same pattern as
// BullDozer's /bulldozer/data/*.json — the app is a thin client over static JSON.
//
// src/data/* are build inputs and are NOT served; this copies the pieces the app
// needs into public/, which Astro emits as-is.
//
//   /alfacat/data/universe.json    all instruments + latest metrics
//   /alfacat/data/meta.json        freshness (generatedAt, latestBar, sources)
//   /alfacat/data/news.json        headlines per symbol
//   /alfacat/data/earnings.json    next earnings per symbol
//   /alfacat/data/glossary.json    reference terms
//   /alfacat/data/ohlc/<SYM>.json  full OHLCV + previous-session summary
//
// Usage: node scripts/export_app_data.mjs   (wired into `npm run data:build`)
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { THEMES, AI_SYMBOLS, AI_LAYERS } from './themes.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA = join(__dirname, '..', 'src', 'data');
const OUT = join(__dirname, '..', 'public', 'data');
mkdirSync(OUT, { recursive: true });

const copy = (name) => {
  const j = JSON.parse(readFileSync(join(DATA, name), 'utf8'));
  writeFileSync(join(OUT, name), JSON.stringify(j));
  return Array.isArray(j) ? j.length : Object.keys(j).length;
};

const PRICES = join(DATA, 'prices');

// Down-sample a close series to `points` evenly-spaced samples — enough to draw
// a legible row sparkline, small enough to ship inline with the universe.
function sparkFrom(closes, points = 24) {
  if (closes.length <= points) return closes.map((c) => +c.toFixed(4));
  const step = (closes.length - 1) / (points - 1);
  const out = [];
  for (let i = 0; i < points; i++) out.push(+closes[Math.round(i * step)].toFixed(4));
  return out;
}

// The app dashboard renders a mini-chart in every row, so bake a tiny recent
// close series (~last 3 months) straight into universe.json — no per-row fetch.
const universe = JSON.parse(readFileSync(join(DATA, 'universe.json'), 'utf8'));
// Silent at the source for a month (scripts/fetch_eod.mjs): kept in the book,
// left out of every theme basket and its index.
const retired = new Set(universe.filter((r) => r.retired).map((r) => r.symbol));
for (const row of universe) {
  try {
    const p = JSON.parse(readFileSync(join(PRICES, `${row.symbol}.json`), 'utf8'));
    const closes = (p.ohlc ?? []).map((r) => r[4]).filter((v) => v != null);
    if (closes.length) row.spark = sparkFrom(closes.slice(-66)); // ~3 trading months
  } catch { /* no price file → row simply has no sparkline */ }
  // Tag thematic membership so the Screener can filter by theme (AI, …).
  const themes = Object.entries(THEMES)
    .filter(([, t]) => !retired.has(row.symbol) && t.symbols.includes(row.symbol))
    .map(([key]) => key);
  if (themes.length) row.themes = themes; else delete row.themes;
}
writeFileSync(join(OUT, 'universe.json'), JSON.stringify(universe));
const nUniverse = universe.length;

const nMeta = copy('meta.json');
const nNews = copy('news.json');
const nEarnings = copy('earnings.json');

// glossary.ts is TypeScript, so lift the array literal out and evaluate it —
// it's our own file and plain object-literal syntax, no imports to resolve.
const gsrc = readFileSync(join(DATA, 'glossary.ts'), 'utf8');
const start = gsrc.indexOf('[', gsrc.indexOf('GLOSSARY'));
const end = gsrc.lastIndexOf(']');
if (start < 0 || end < 0) throw new Error('cannot locate GLOSSARY array literal');
const glossary = new Function(`return ${gsrc.slice(start, end + 1)}`)();
writeFileSync(join(OUT, 'glossary.json'), JSON.stringify(glossary));

// changelog.ts → changelog.json (same lift-the-literal trick as the glossary).
const csrc = readFileSync(join(DATA, 'changelog.ts'), 'utf8');
const cs = csrc.indexOf('[', csrc.indexOf('CHANGELOG'));
const ce = csrc.lastIndexOf(']');
const changelog = new Function(`return ${csrc.slice(cs, ce + 1)}`)();
writeFileSync(join(OUT, 'changelog.json'), JSON.stringify(changelog));

// --- News feed: flatten per-symbol headlines into one date-sorted stream ---
const nameBySym = Object.fromEntries(universe.map((u) => [u.symbol, u.name]));
const news = JSON.parse(readFileSync(join(DATA, 'news.json'), 'utf8'));
const feed = [];
for (const [sym, items] of Object.entries(news)) {
  if (sym.startsWith('_') || !Array.isArray(items)) continue;
  for (const it of items) {
    // Skip malformed entries — a title-less item would crash the dedupe below,
    // and a linkless headline isn't useful.
    if (!it || typeof it.t !== 'string' || !it.t.trim() || !it.l) continue;
    feed.push({
      symbol: sym, name: nameBySym[sym] ?? sym,
      t: it.t, l: it.l, d: it.d ?? '', s: it.s ?? '',
      ts: Date.parse(it.d) || 0,
    });
  }
}
feed.sort((a, b) => b.ts - a.ts);
// Yahoo tags one market-wide story to many tickers, so the same headline
// arrives under SPY, QQQ, IWM… — keep only the first (newest) of each title.
const seenTitles = new Set();
const dedupedFeed = [];
for (const it of feed) {
  const key = it.t.trim().toLowerCase();
  if (seenTitles.has(key)) continue;
  seenTitles.add(key);
  dedupedFeed.push(it);
}
writeFileSync(join(OUT, 'news-feed.json'), JSON.stringify(dedupedFeed.slice(0, 50)));

// --- Index-movement lines for the News chart, all rebased to 100 on a shared
// US-trading-day axis so they overlay. "AlfaCat Composite" is an equal-weight
// index of our US stocks + ETFs; the rest are read straight off a benchmark's
// close series (VOO=S&P 500, QQQ=Nasdaq 100, GLD=gold, BTC).
const closesMap = {}; // symbol -> Map(dateStr -> close)
for (const row of universe) {
  try {
    const p = JSON.parse(readFileSync(join(PRICES, `${row.symbol}.json`), 'utf8'));
    const m = new Map();
    for (const r of (p.ohlc ?? [])) m.set(new Date(r[0]).toISOString().slice(0, 10), r[4]);
    closesMap[row.symbol] = m;
  } catch { /* skip */ }
}
const usSymbols = universe
  .filter((u) => u.class === 'us-stock' || u.class === 'etf')
  .map((u) => u.symbol)
  .filter((s) => closesMap[s]?.size);
// Axis = the union of recent US trading days across all constituents (last
// ~252 = one trading year, so clients can offer 1M/3M/6M/1Y windows), built as
// a union so a single missing/renamed ticker can't zero out the whole chart —
// as it would if the axis hung off one hardcoded symbol.
const axis = [
  ...new Set(usSymbols.flatMap((s) => [...closesMap[s].keys()])),
].sort().slice(-252);

// Each constituent's baseline = its first available close within the axis
// window (not a single anchor date), so a ticker with a gap on day 0 or a
// short history still contributes on the days it does have.
const baseline = {};
for (const s of usSymbols) {
  for (const day of axis) {
    const c = closesMap[s].get(day);
    if (c != null) { baseline[s] = c; break; }
  }
}
// Equal-weight index over a set of symbols: mean of close ÷ own baseline.
const equalWeight = (symbols) => axis.map((day) => {
  let sum = 0, n = 0;
  for (const s of symbols) {
    const base = baseline[s], c = closesMap[s]?.get(day);
    if (base && c != null) { sum += c / base; n++; }
  }
  return n ? (sum / n) : null;
});

// AlfaCat Composite — the whole US book.
const composite = equalWeight(usSymbols);

// AlfaCat AI — the AI build-out: chips & foundry (NVDA, AMD, TSM, ASML, AVGO,
// MU, ARM, MRVL, INTC), the hyperscalers training the models (MSFT, GOOGL,
// AMZN, META, ORCL), AI-native platforms (PLTR, NBIS) and the picks-and-shovels
// hardware that data centres actually run on (SMCI, VRT, ANET).
const aiMembers = AI_SYMBOLS.filter((s) => baseline[s] != null && !retired.has(s));
const aiIndex = equalWeight(aiMembers);

// Rebase a raw series (sampled on the axis) to 100 on its first present point.
const rebase = (raw) => {
  const first = raw.find((v) => v != null);
  if (first == null) return null;
  return raw.map((v) => (v == null ? null : +((v / first) * 100).toFixed(2)));
};
// 1-day change from the last two NON-NULL closes (a null latest close would
// otherwise fabricate a change against whatever preceded it).
const dayChg = (sym) => {
  const vals = [...(closesMap[sym]?.values() ?? [])].filter((v) => v != null);
  if (vals.length < 2) return null;
  const [prev, last] = [vals.at(-2), vals.at(-1)];
  return prev ? +(((last - prev) / prev) * 100).toFixed(2) : null;
};
const sampled = (sym) => axis.map((d) => closesMap[sym]?.get(d) ?? null);

// Mean 1-day change of a basket (axis-independent, so a day-0 gap never
// excludes a valid mover).
const basketChg = (symbols) => {
  const cs = symbols.map(dayChg).filter((v) => v != null);
  return cs.length ? +((cs.reduce((a, b) => a + b, 0) / cs.length)).toFixed(2) : null;
};

const lines = [
  // Naming the constituent count is not decoration. This index is recomputed
  // nightly from whatever is currently in the book, so when the universe went
  // from 75 US names to 534 the whole published curve changed shape overnight
  // under an unchanged label — yesterday's screenshot no longer matches today's
  // chart for the same dates. Saying "534 US names" makes the basis visible
  // instead of leaving the reader to assume it never moved.
  { key: 'ALFA', name: `AlfaCat Composite (${usSymbols.length.toLocaleString('en-US')} US names)`, chg: basketChg(usSymbols), raw: composite },
  { key: 'AIDX', name: 'AlfaCat AI', chg: basketChg(aiMembers), raw: aiIndex },
  { key: 'VOO', name: 'S&P 500', chg: dayChg('VOO'), raw: sampled('VOO') },
  { key: 'QQQ', name: 'Nasdaq 100', chg: dayChg('QQQ'), raw: sampled('QQQ') },
  { key: 'GLD', name: 'Gold', chg: dayChg('GLD'), raw: sampled('GLD') },
  { key: 'BTC', name: 'Bitcoin', chg: dayChg('BTC'), raw: sampled('BTC') },
  { key: 'WTI', name: 'Oil (WTI)', chg: dayChg('WTI'), raw: sampled('WTI') },
  { key: 'WHEAT', name: 'Wheat', chg: dayChg('WHEAT'), raw: sampled('WHEAT') },
];
// --- 10Y window: weekly closes for the benchmark lines, fetched separately
// (prices_long/). The composites can't honestly stretch back a decade, so
// they have no long series and clients drop them in this window.
const PRICES_LONG = join(DATA, 'prices_long');
const longCloses = {};
try {
  for (const f of readdirSync(PRICES_LONG)) {
    const p = JSON.parse(readFileSync(join(PRICES_LONG, f), 'utf8'));
    const m = new Map();
    for (const r of (p.ohlc ?? [])) m.set(new Date(r[0]).toISOString().slice(0, 10), r[4]);
    longCloses[p.symbol] = m;
  }
} catch { /* no long data yet — the block is simply absent */ }
const longKeys = Object.keys(longCloses);
const longAxis = [...new Set(longKeys.flatMap((s2) => [...longCloses[s2].keys()]))].sort();
const long = longKeys.length ? {
  dates: longAxis,
  lines: longKeys.map((sym) => {
    const raw2 = longAxis.map((d) => longCloses[sym].get(d) ?? null);
    const first = raw2.find((v) => v != null);
    return {
      key: sym,
      values: first == null ? raw2 : raw2.map((v) => (v == null ? null : +((v / first) * 100).toFixed(2))),
    };
  }),
} : null;

// What each in-house index is made of — surfaced in the UI so the line isn't
// a black box.
const members = { ALFA: usSymbols, AIDX: aiMembers };
// Theme baskets beyond AI. They cross markets — Frankfurt, Seoul, Tokyo —
// whose trading days differ from the US axis, so each member's last close
// carries forward: a local holiday must not change who is in the mean, or the
// line jumps on composition alone.
const basketIndex = (symbols) => {
  const live = symbols.filter((s) => closesMap[s]?.size && !retired.has(s));
  const last = {}, base = {};
  const values = axis.map((day) => {
    let sum = 0, n = 0;
    for (const s of live) {
      const c = closesMap[s].get(day);
      if (c != null) last[s] = c;
      const v = last[s];
      if (v == null) continue;
      if (base[s] == null) base[s] = v;
      sum += v / base[s];
      n++;
    }
    return n ? sum / n : null;
  });
  return { live, values };
};
const themeLines = Object.entries(THEMES)
  .filter(([k]) => k !== 'ai')
  .map(([k, t]) => {
    const { live, values } = basketIndex(t.symbols);
    return {
      key: t.index, name: t.name, theme: k, label: t.label,
      chg: basketChg(live), values: rebase(values), members: live,
      layers: t.layers.map((l) => ({ ...l, symbols: l.symbols.filter((x) => live.includes(x)) })),
    };
  })
  .filter((L) => L.values && L.members.length);

const indices = {
  dates: axis,
  ...(long ? { long } : {}),
  // Not in `lines`: the News chart builds a chip per line, and five more would
  // crowd it. The app's theme screens read these.
  themes: themeLines,
  lines: lines
    .map((L) => ({
      key: L.key, name: L.name, chg: L.chg, values: rebase(L.raw),
      ...(members[L.key] ? { members: members[L.key] } : {}),
      // The AI screen groups the basket by layer (scripts/themes.mjs).
      ...(L.key === 'AIDX' ? { theme: 'ai', label: THEMES.ai.label, layers: AI_LAYERS.map((l) => ({ ...l, symbols: l.symbols.filter((x) => aiMembers.includes(x)) })) } : {}),
    }))
    .filter((L) => L.values),
};
writeFileSync(join(OUT, 'indices.json'), JSON.stringify(indices));

// Full OHLCV + session per instrument — powers the app's ticker chart and the
// "Previous session" tiles. Fetched on demand, one file per symbol.
const OHLC_OUT = join(OUT, 'ohlc');
mkdirSync(OHLC_OUT, { recursive: true });
// These keep the raw symbol. The slug exists for ticker page *directories*,
// where a trailing ".L" can be read as a file extension; a dot inside a
// filename is ordinary — universe.json has one — and renaming these would
// strand every app build already on a device, which asks for the raw symbol.
// Last 40 closes per symbol, for the watchlist sparklines. This used to be
// inlined into markets/index.html for every instrument in the book — at 1312
// rows that is ~400 KB of literal in the HTML for the ~24 sparks anyone ever
// sees. Shipped as its own cacheable file and fetched after first paint.
const sparks = {};
let nOhlc = 0;
for (const f of readdirSync(PRICES)) {
  if (!f.endsWith('.json')) continue;
  const p = JSON.parse(readFileSync(join(PRICES, f), 'utf8'));
  if (!p.ohlc?.length) continue;
  // The symbol's own headlines ride along: the app's ticker page used to
  // fetch the whole news.json (3.6 MB, ~830 KB gzipped) for these few lines.
  // news.json stays published for builds that still read it.
  const own = Array.isArray(news[p.symbol]) ? news[p.symbol].filter((it) => it?.t && it?.l) : [];
  writeFileSync(join(OHLC_OUT, `${p.symbol}.json`), JSON.stringify({
    symbol: p.symbol, ccy: p.ccy, source: p.source, ohlc: p.ohlc,
    ...(p.session ? { session: p.session } : {}),
    news: own.slice(0, 8),
  }));
  const closes = p.ohlc.slice(-40).map((r) => r[4]);
  if (closes.length) sparks[p.symbol] = closes;
  nOhlc++;
}
writeFileSync(join(OUT, 'sparks.json'), JSON.stringify(sparks));

console.log(
  `app data → public/data/: universe ${nUniverse}, meta ${nMeta} keys, news ${nNews}, ` +
  `earnings ${nEarnings}, glossary ${glossary.length}, ohlc ${nOhlc}, ` +
  `sparks ${Object.keys(sparks).length}, changelog ${changelog.length}, news-feed ${Math.min(dedupedFeed.length, 50)} (deduped from ${feed.length}), ` +
  `indices ${indices.lines.length} lines × ${axis.length} days`
);
