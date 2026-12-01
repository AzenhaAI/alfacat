// Index membership for the AlfaCat universe, from Wikipedia's constituent tables.
//
// Why Wikipedia: the index owners (S&P, Deutsche Börse, JPX, HKEX) either sell the
// membership list or hide it behind a session, and Stooq now answers scripted CSV
// requests with a bot-challenge page. Wikipedia's tables are keyless, stable and
// carry the two fields no keyless price API gives us — company name and sector.
//
// This is NOT a nightly job. Index membership changes a few times a year, so the
// output is committed and refreshed on demand:  node scripts/fetch_constituents.mjs
//
// Writes src/data/constituents.json = { <index>: [{sym, name, sector, region, market}] }
// where `sym` is already a Yahoo-resolvable ticker (suffix included).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, '..', 'src', 'data', 'constituents.json');
const UA = { 'User-Agent': 'AlfaCat/1.0 (personal markets workbench; contact agent@azenha.ai)' };

const strip = (h) => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ')
  .replace(/&#\d+;/g, '').replace(/\[[^\]]*\]/g, '').trim();
const rowsOf = (t) => (t.match(/<tr[\s\S]*?<\/tr>/g) || [])
  .map((tr) => (tr.match(/<t[hd][\s\S]*?<\/t[hd]>/g) || []).map(strip));
const wiki = async (page, raw = false) => {
  const url = raw
    ? `https://en.wikipedia.org/w/index.php?title=${page}&action=raw`
    : `https://en.wikipedia.org/api/rest_v1/page/html/${page}`;
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${page}: HTTP ${r.status}`);
  return r.text();
};

// Ticker shapes vary by market: US share classes use a dash (BRK-B), Indian tickers
// run past six characters (BAJFINANCE), and everywhere else the dot is a market suffix.
const TICKERISH = /^[A-Z0-9]{1,12}(-[A-Z])?(\.[A-Z]{1,2})?$/;

const TABLE_INDICES = {
  sp500:  { page: 'List_of_S%26P_500_companies', suffix: '',    region: 'us',   market: 'NYSE/NASDAQ' },
  sp400:  { page: 'List_of_S%26P_400_companies', suffix: '',    region: 'us',   market: 'NYSE/NASDAQ' },
  sp600:  { page: 'List_of_S%26P_600_companies', suffix: '',    region: 'us',   market: 'NYSE/NASDAQ' },
  tsx60:  { page: 'S%26P%2FTSX_60',                suffix: '.TO', region: 'ca',   market: 'TSX' },
  dax:    { page: 'DAX',                         suffix: '.DE', region: 'eu',   market: 'XETRA' },
  cac:    { page: 'CAC_40',                      suffix: '.PA', region: 'eu',   market: 'Euronext Paris' },
  ftse:   { page: 'FTSE_100_Index',              suffix: '.L',  region: 'eu',   market: 'LSE' },
  estoxx: { page: 'EURO_STOXX_50',               suffix: '',    region: 'eu',   market: 'Euronext/XETRA' },
  smi:    { page: 'Swiss_Market_Index',          suffix: '.SW', region: 'eu',   market: 'SIX' },
  aex:    { page: 'AEX_index',                   suffix: '.AS', region: 'eu',   market: 'Euronext Amsterdam' },
  ibex:   { page: 'IBEX_35',                     suffix: '.MC', region: 'eu',   market: 'BME' },
  mib:    { page: 'FTSE_MIB',                    suffix: '.MI', region: 'eu',   market: 'Borsa Italiana' },
  nifty:  { page: 'NIFTY_50',                    suffix: '.NS', region: 'asia', market: 'NSE' },
  hsi:    { page: 'Hang_Seng_Index',             suffix: '.HK', region: 'asia', market: 'HKEX', hk: true },
  ndx:    { page: 'List_of_NASDAQ-100_companies', suffix: '',   region: 'us',   market: 'NASDAQ' },
  omx:    { page: 'OMX_Stockholm_30',            suffix: '.ST', region: 'eu',   market: 'Nasdaq Stockholm' },
  asx:    { page: 'S%26P%2FASX_50',                suffix: '.AX', region: 'asia', market: 'ASX' },
  // Singapore writes its cells as "SGX: A17U"; the code is what follows the colon.
  sti:    { page: 'Straits_Times_Index',         suffix: '.SI', region: 'asia', market: 'SGX', prefixed: true },
  // The KOSPI page itself carries only closing levels; the members live on KOSPI 200.
  kospi:  { page: 'KOSPI_200',                   suffix: '.KS', region: 'asia', market: 'KRX', digits6: true },
};

const out = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [key, cfg] of Object.entries(TABLE_INDICES)) {
  let html;
  try { html = await wiki(cfg.page); }
  catch (e) { console.warn(`FAIL ${key}: ${e.message} (keeping previous)`); continue; }

  // Pick the constituent table by what its ticker column CONTAINS, not by size —
  // these pages also carry long "closing level by year" tables that win on rows
  // and whose first column looks like a header match.
  let best = null;
  for (const t of html.match(/<table[\s\S]*?<\/table>/g) || []) {
    const r = rowsOf(t);
    if (r.length < 15) continue;
    const hdr = r[0].map((h) => h.toLowerCase());
    for (let col = 0; col < hdr.length; col++) {
      if (!/ticker|symbol|epic|code/.test(hdr[col])) continue;
      const vals = r.slice(1).map((x) => (x[col] || '').trim()).filter(Boolean);
      if (!vals.length) continue;
      const hit = vals.filter((v) => (cfg.hk ? /\d/.test(v) : TICKERISH.test(cfg.prefixed ? v.replace(/^[A-Z]+:\s*/, '') : v))).length / vals.length;
      if (hit > 0.8 && (!best || vals.length > best.n)) best = { r, col, hdr, n: vals.length };
    }
  }
  if (!best) { console.warn(`FAIL ${key}: no constituent table (page layout changed?)`); continue; }

  const nameCol = best.hdr.findIndex((h) => /company|name|security/.test(h));
  const secCol = best.hdr.findIndex((h) => /sector|industry|icb/.test(h));
  const seen = new Set();
  out[key] = [];
  for (const row of best.r.slice(1)) {
    let v = (row[best.col] || '').trim();
    if (!v) continue;
    if (cfg.hk) {
      // Hong Kong cells read "SEHK: 5" and Yahoo wants a zero-padded four-digit code.
      const d = v.match(/\d+/); if (!d) continue;
      v = String(+d[0]).padStart(4, '0');
    } else if (cfg.prefixed) {
      v = v.replace(/^[A-Z]+:\s*/, '');
      if (!TICKERISH.test(v)) continue;
    } else if (cfg.digits6) {
      const d = v.match(/\d+/); if (!d) continue;
      v = String(+d[0]).padStart(6, '0');
    } else {
      if (!TICKERISH.test(v)) continue;
      if (cfg.region === 'us') v = v.replace(/\./g, '-');
    }
    // Wikipedia writes BT Group as "BT.A"; on Yahoo that dot is a dash, and
    // leaving it produces BT.A.L, which 404s forever.
    if ((cfg.suffix === '.L' || cfg.suffix === '.TO') && v.includes('.')) v = v.replace(/\./g, '-');
    const sym = /\.[A-Z]{1,2}$/i.test(v) ? v.toUpperCase() : v.toUpperCase() + cfg.suffix;
    if (seen.has(sym)) continue;
    seen.add(sym);
    out[key].push({
      sym,
      name: nameCol >= 0 ? row[nameCol] || null : null,
      sector: secCol >= 0 ? row[secCol] || null : null,
      region: cfg.region,
      market: cfg.market,
    });
  }
  console.log(`ok   ${key.padEnd(7)} ${String(out[key].length).padStart(3)} names`);
  await sleep(250);
}

// The Nikkei 225 keeps its members as per-sector bullet lists rather than a table:
//   *[[Toyota|Toyota Motor]] Corp. ({{tyo2|7203}})
try {
  const t = await wiki('Nikkei_225', true);
  const body = t.slice(t.indexOf('==Components=='), t.indexOf('==See also=='));
  out.nikkei = [];
  let sector = null;
  for (const line of body.split('\n')) {
    const h = line.match(/^===\s*(.+?)\s*===$/);
    if (h) { sector = h[1]; continue; }
    const m = line.match(/^\*\s*(.+?)\s*\(\{\{tyo2?\|([0-9A-Z]{4})\}\}\)/);
    if (!m) continue;
    out.nikkei.push({
      sym: `${m[2]}.T`,
      name: m[1].replace(/\[\[([^\]|]+\|)?([^\]]+)\]\]/g, '$2').replace(/'''?/g, '').trim(),
      sector, region: 'asia', market: 'TSE',
    });
  }
  console.log(`ok   nikkei  ${String(out.nikkei.length).padStart(3)} names`);
} catch (e) { console.warn(`FAIL nikkei: ${e.message}`); }

const uniq = new Set(Object.values(out).flat().map((r) => r.sym));
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(`\ndone — ${uniq.size} unique symbols across ${Object.keys(out).length} indices -> src/data/constituents.json`);
