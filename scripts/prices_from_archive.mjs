// Build src/data/prices/*.json from the deep archive in
// ~/Documents/alfacat_archive/harvest-*/raw_daily instead of re-fetching.
//
// The archive holds each instrument's full daily history as Yahoo returned it;
// the site only needs the trailing year. Deriving locally means the 1312-symbol
// backfill costs zero requests, which matters because Yahoo's limiter is the
// binding constraint on this pipeline, not bandwidth.
//
// Usage: node scripts/prices_from_archive.mjs [harvest-dir]
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { venueName } from './venue.mjs';
import { ytdChange } from './ytd.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA = join(__dirname, '..', 'src', 'data');
const PRICES = join(DATA, 'prices');

const ARCHIVE = process.argv[2] ??
  join(homedir(), 'Documents', 'alfacat_archive', 'harvest-2026-08-21', 'raw_daily');
if (!existsSync(ARCHIVE)) {
  console.error(`no archive at ${ARCHIVE}`);
  process.exit(1);
}

const universe = JSON.parse(readFileSync(join(DATA, 'universe.json'), 'utf8'));
const bySlug = new Map(universe.map((u) => [u.symbol.replace(/[^A-Za-z0-9._=^-]/g, '_'), u]));
// The archive also holds the Yahoo ids of rows whose internal symbol differs
// (crypto BTC-USD, fx EURUSD=X, indices ^FTSE), so map those back too.
const YID = { 'GC=F': 'XAUUSD', 'SI=F': 'XAGUSD', 'CL=F': 'WTI', 'BZ=F': 'BRENT', 'NG=F': 'NATGAS',
              'HG=F': 'COPPER', 'ZW=F': 'WHEAT', '^FTSE': 'FTSE100', '^HSI': 'HSI', '^N225': 'N225',
              '^GDAXI': 'DAX', '^STOXX50E': 'STOXX50', '000001.SS': 'SHCOMP', 'EEM': 'EMRG' };
const bySymbol = new Map(universe.map((u) => [u.symbol, u]));
const resolve = (id) => {
  if (YID[id] && bySymbol.has(YID[id])) return bySymbol.get(YID[id]);
  if (bySymbol.has(id)) return bySymbol.get(id);
  const m = id.match(/^(.+)-USD$/); if (m && bySymbol.has(m[1])) return bySymbol.get(m[1]);
  const f = id.match(/^(.+)=X$/);   if (f && bySymbol.has(f[1])) return bySymbol.get(f[1]);
  return bySlug.get(id) ?? null;
};

let ok = 0, skip = 0, unmatched = [];
for (const f of readdirSync(ARCHIVE)) {
  if (!f.endsWith('.json.gz')) continue;
  const id = f.replace(/\.json\.gz$/, '');
  const row = resolve(id);
  if (!row) { unmatched.push(id); continue; }

  const r = JSON.parse(gunzipSync(readFileSync(join(ARCHIVE, f))))?.chart?.result?.[0];
  if (!r?.timestamp?.length || !r?.meta?.currency) { skip++; continue; }
  const q = r.indicators.quote[0];
  const out = [];
  for (let i = 0; i < r.timestamp.length; i++) {
    const c = q.close[i];
    if (c == null) continue;
    const lvl = (v) => (typeof v === 'number' && v > 0 ? v : c);
    out.push([r.timestamp[i] * 1000, lvl(q.open[i]), lvl(q.high[i]), lvl(q.low[i]), c, q.volume[i] ?? 0]);
  }
  const ohlc = out.slice(-260);
  if (!ohlc.length) { skip++; continue; }

  // Same normalisations the live fetcher applies — pence to pounds, and
  // rounding to the series' own precision rather than a flat 2dp.
  const MINOR = { GBp: 'GBP', USX: 'USD', ZAc: 'ZAR', ILA: 'ILS' };
  const major = MINOR[r.meta.currency];
  if (major) {
    for (const b of ohlc) { b[1] /= 100; b[2] /= 100; b[3] /= 100; b[4] /= 100; }
    row.ccy = major;
  } else {
    row.ccy = r.meta.currency;
  }
  const lo = Math.min(...ohlc.map((b) => b[4]).filter((v) => v > 0));
  const dp = lo < 1 ? 6 : lo < 10 ? 4 : 2;
  for (const b of ohlc) for (let k = 1; k <= 4; k++) b[k] = +b[k].toFixed(dp);

  // Always prefer the venue name Yahoo reports. The constituent lists carry
  // placeholders ("Euronext/XETRA", "NYSE/NASDAQ") and taking those whenever
  // they lacked a slash split single venues in two: ASML.AS landed under
  // "Amsterdam" because it is also in the EURO STOXX list, while ABN.AS
  // stayed "Euronext Amsterdam" — same exchange, two filter chips, each
  // hiding half the rows from the other.
  row.exch = venueName(row.class, r.meta.fullExchangeName, row.exch);
  if (r.meta.longName && (!row.name || row.name === row.symbol)) row.name = r.meta.longName;

  const lb = ohlc.at(-1);
  writeFileSync(join(PRICES, `${row.symbol}.json`), JSON.stringify({
    symbol: row.symbol, ccy: row.ccy, source: 'yahoo', ohlc,
    session: { date: new Date(lb[0]).toISOString().slice(0, 10),
               o: lb[1], h: lb[2], l: lb[3], c: lb[4], vol: lb[5], turnover: null, vwap: null },
  }));
  const c = ohlc.map((b) => b[4]);
  const last = c.at(-1), prev = c.at(-2);
  // Cents are not enough for a price under a dollar: DOGE at 0.04698 read 0.05.
  row.price = +last.toFixed(last < 1 ? 6 : last < 10 || row.class === 'fx' ? 4 : 2);
  row.chg1d = prev ? +(((last - prev) / prev) * 100).toFixed(2) : null;
  row.bars = ohlc.length;
  // From the previous year's last close — see scripts/ytd.mjs.
  const ytd = ytdChange(ohlc);
  if (ytd != null) row.chgYTD = ytd;
  else delete row.chgYTD;
  row.asof = new Date(lb[0]).toISOString().slice(0, 10);
  delete row.sample;
  ok++;
}

const { enrich } = await import('./metrics.mjs');
enrich(universe, PRICES);
writeFileSync(join(DATA, 'universe.json'), JSON.stringify(universe, null, 0));
const priced = universe.filter((u) => u.price != null).length;
console.log(`derived ${ok} price files, skipped ${skip}, unmatched ${unmatched.length}${unmatched.length ? ': ' + unmatched.slice(0, 8).join(', ') : ''}`);
console.log(`universe: ${priced}/${universe.length} rows priced`);
