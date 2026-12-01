// Merge index membership (src/data/constituents.json) into the instrument
// universe. Additive only: every existing row is preserved byte for byte,
// because those 118 are hand-curated and carry themes, overrides and history
// this script has no business rewriting.
//
// New rows arrive with NO price and NO fundamentals. That is deliberate —
// seed.mjs used to synthesise a plausible random-walk series for anything it
// did not have, which is fine for 118 rows a human eyeballed and a liability
// at 1300, where a permanently-404ing ticker would render invented prices
// indefinitely. fetch_eod.mjs fills in price, currency and exchange from the
// live feed; a row it never resolves simply stays priceless and shows a dash.
//
// Usage: node scripts/build_universe.mjs [--dry]
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA = join(__dirname, '..', 'src', 'data');
const dry = process.argv.includes('--dry');

const universe = JSON.parse(readFileSync(join(DATA, 'universe.json'), 'utf8'));
const cons = JSON.parse(readFileSync(join(DATA, 'constituents.json'), 'utf8'));

// Where an instrument trades, for the Screener's region chips. Crypto, FX,
// commodities and world indices are not "somewhere" — they get 'global' so a
// region filter never silently hides them.
// Members the source cannot price, so a row would only ever show a dash.
const UNPRICED = new Map([
  ['CWEN-A', 'Clearway class A: Yahoo answers "no data" under every spelling; class C (CWEN) is in the book'],
  ['000126.KS', 'no such listing at Yahoo; the KOSPI 200 table entry does not resolve'],
]);

const REGION_CLASS = { us: 'us-stock', ca: 'ca-stock', eu: 'eu-stock', asia: 'asia-stock' };
const regionOfExisting = (u) =>
  u.class === 'us-stock' || u.class === 'etf' ? 'us' : u.class === 'moex' ? 'ru' : 'global';

for (let i = universe.length - 1; i >= 0; i--) {
  if (universe[i].price == null && UNPRICED.has(universe[i].symbol)) universe.splice(i, 1);
}
const bySymbol = new Map(universe.map((u) => [u.symbol, u]));
let added = 0, tagged = 0, membership = 0;

// Backfill region on the rows that predate it, without touching anything else.
for (const u of universe) {
  if (!u.region) { u.region = regionOfExisting(u); tagged++; }
}

// ETFs have no index to scrape, so the shelf is written down: the broad
// market, the sectors, bonds, metals and the leveraged pairs people actually
// type. Fifteen used to be the whole shelf, and "IWM" was a miss.
const ETFS = [
  ['SPY', 'SPDR S&P 500 ETF'], ['IVV', 'iShares Core S&P 500 ETF'], ['VOO', 'Vanguard S&P 500 ETF'],
  ['VTI', 'Vanguard Total Stock Market ETF'], ['QQQ', 'Invesco QQQ Trust'], ['IWM', 'iShares Russell 2000 ETF'],
  ['DIA', 'SPDR Dow Jones Industrial Average ETF'], ['VT', 'Vanguard Total World Stock ETF'],
  ['VEA', 'Vanguard FTSE Developed Markets ETF'], ['VWO', 'Vanguard FTSE Emerging Markets ETF'],
  ['EFA', 'iShares MSCI EAFE ETF'], ['EEM', 'iShares MSCI Emerging Markets ETF'],
  ['VUG', 'Vanguard Growth ETF'], ['VTV', 'Vanguard Value ETF'], ['VIG', 'Vanguard Dividend Appreciation ETF'],
  ['VYM', 'Vanguard High Dividend Yield ETF'], ['SCHD', 'Schwab U.S. Dividend Equity ETF'],
  ['XLK', 'Technology Select Sector SPDR'], ['XLF', 'Financial Select Sector SPDR'], ['XLE', 'Energy Select Sector SPDR'],
  ['XLV', 'Health Care Select Sector SPDR'], ['XLI', 'Industrial Select Sector SPDR'], ['XLY', 'Consumer Discretionary Select Sector SPDR'],
  ['XLP', 'Consumer Staples Select Sector SPDR'], ['XLU', 'Utilities Select Sector SPDR'], ['XLB', 'Materials Select Sector SPDR'],
  ['XLRE', 'Real Estate Select Sector SPDR'], ['XLC', 'Communication Services Select Sector SPDR'],
  ['SMH', 'VanEck Semiconductor ETF'], ['SOXX', 'iShares Semiconductor ETF'], ['ARKK', 'ARK Innovation ETF'],
  ['TLT', 'iShares 20+ Year Treasury Bond ETF'], ['IEF', 'iShares 7-10 Year Treasury Bond ETF'], ['SHY', 'iShares 1-3 Year Treasury Bond ETF'],
  ['BND', 'Vanguard Total Bond Market ETF'], ['AGG', 'iShares Core U.S. Aggregate Bond ETF'],
  ['LQD', 'iShares iBoxx $ Investment Grade Corporate Bond ETF'], ['HYG', 'iShares iBoxx $ High Yield Corporate Bond ETF'],
  ['GLD', 'SPDR Gold Shares'], ['IAU', 'iShares Gold Trust'], ['SLV', 'iShares Silver Trust'],
  ['USO', 'United States Oil Fund'], ['UNG', 'United States Natural Gas Fund'], ['IBIT', 'iShares Bitcoin Trust ETF'],
  ['VNQ', 'Vanguard Real Estate ETF'], ['TQQQ', 'ProShares UltraPro QQQ'], ['SQQQ', 'ProShares UltraPro Short QQQ'],
  ['SOXL', 'Direxion Daily Semiconductor Bull 3X'], ['UVXY', 'ProShares Ultra VIX Short-Term Futures ETF'],
  ['JEPI', 'JPMorgan Equity Premium Income ETF'],
];
for (const [symbol, name] of ETFS) {
  if (bySymbol.has(symbol)) continue;
  const row = { symbol, name, class: 'etf', exch: 'NYSE/NASDAQ', ccy: null, sector: 'ETF', region: 'us', indices: [] };
  universe.push(row); bySymbol.set(symbol, row); added++;
}

// Single names no scraped index brings in, written down for a theme basket
// that would be thin without them (scripts/themes.mjs): cybersecurity lacked
// Zscaler, Cloudflare, Check Point and SentinelOne; GLP-1 lacked Novo
// Nordisk (its NYSE ADR) and Viking.
const EXTRA_STOCKS = [
  ['ZS', 'Zscaler', 'Technology'], ['NET', 'Cloudflare', 'Technology'],
  ['CHKP', 'Check Point Software', 'Technology'], ['S', 'SentinelOne', 'Technology'],
  ['NVO', 'Novo Nordisk', 'Health Care'], ['VKTX', 'Viking Therapeutics', 'Health Care'],
];
for (const [symbol, name, sector] of EXTRA_STOCKS) {
  if (bySymbol.has(symbol)) continue;
  const row = { symbol, name, class: 'us-stock', exch: 'NYSE/NASDAQ', ccy: null, sector, region: 'us', indices: [] };
  universe.push(row); bySymbol.set(symbol, row); added++;
}

for (const [idx, list] of Object.entries(cons)) {
  for (const c of list) {
    if (UNPRICED.has(c.sym)) continue;
    const existing = bySymbol.get(c.sym);
    if (existing) {
      // Already in the book — just record that it is also an index member, so
      // the Screener can offer "S&P 500 only" without a second source of truth.
      const m = new Set(existing.indices ?? []);
      if (!m.has(idx)) { m.add(idx); existing.indices = [...m]; membership++; }
      continue;
    }
    const row = {
      symbol: c.sym,
      name: c.name || c.sym,
      class: REGION_CLASS[c.region] ?? 'us-stock',
      exch: c.market || null,
      ccy: null,          // filled from Yahoo meta on the first successful fetch
      sector: c.sector || null,
      region: c.region,
      indices: [idx],
    };
    universe.push(row);
    bySymbol.set(row.symbol, row);
    added++;
  }
}

const counts = universe.reduce((m, u) => ((m[u.class] = (m[u.class] ?? 0) + 1), m), {});
const regions = universe.reduce((m, u) => ((m[u.region] = (m[u.region] ?? 0) + 1), m), {});
console.log(`added ${added} rows, tagged ${tagged} existing rows with a region, recorded ${membership} index memberships`);
console.log('classes:', counts);
console.log('regions:', regions);
console.log(`universe: ${universe.length} rows`);

if (dry) { console.log('(dry run — nothing written)'); process.exit(0); }
writeFileSync(join(DATA, 'universe.json'), JSON.stringify(universe, null, 0));
console.log('-> src/data/universe.json');
