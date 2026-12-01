// Forward earnings dates + valuation ratios (P/B, ROE) from Finnhub (free tier).
// Needs FINNHUB_TOKEN in the environment (GitHub Secret). Without it, keeps prior
// data and exits cleanly, so local builds still work.
// Writes src/data/earnings.json = { SYM: { date, epsEst, hour } } and merges
// nextEarnings / pb / roe into src/data/universe.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA = join(__dirname, '..', 'src', 'data');
const universe = JSON.parse(readFileSync(join(DATA, 'universe.json'), 'utf8'));
const EARN = join(DATA, 'earnings.json');

const TOKEN = process.env.FINNHUB_TOKEN;
if (!TOKEN) {
  console.warn('FINNHUB_TOKEN not set — skipping earnings fetch (keeping existing data).');
  if (!existsSync(EARN)) writeFileSync(EARN, '{}');
  process.exit(0);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = new Date().toISOString().slice(0, 10);
const to = new Date(Date.now() + 120 * 86400000).toISOString().slice(0, 10);
const num = (v, d = 2) => (v == null || isNaN(v)) ? null : +(+v).toFixed(d);

// Finnhub's market cap is in the company's reporting currency: TSM files in
// TWD, so its "cap" came out near 35 trillion next to a USD price, the
// sanity check in metrics.mjs dropped it, and the Screener's "Has P/E & cap"
// filter — and every Ask question with a P/E condition — left TSMC out.
// A figure no company reaches is converted at the day's rate instead, the
// currency taken from the company profile, or from its country where the
// profile names the listing's USD.
const COUNTRY_CCY = { TW: 'TWD', JP: 'JPY', KR: 'KRW', IN: 'INR', CN: 'CNY', HK: 'HKD', BR: 'BRL', MX: 'MXN', ID: 'IDR', CL: 'CLP', CO: 'COP', AR: 'ARS', ZA: 'ZAR', TH: 'THB', PH: 'PHP' };
async function inUsd(symbol, mcap) {
  try {
    await sleep(1100);
    const pr = await (await fetch(`https://finnhub.io/api/v1/stock/profile2?symbol=${symbol}&token=${TOKEN}`)).json();
    const ccy = pr?.currency && pr.currency !== 'USD' ? pr.currency : COUNTRY_CCY[pr?.country];
    if (!ccy) throw new Error(`no reporting currency (profile says ${pr?.currency ?? '-'}, ${pr?.country ?? '-'})`);
    const fx = await (await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${ccy}=X?range=5d&interval=1d`, { headers: { 'User-Agent': 'AlfaCat/1.0 (personal markets workbench; contact agent@azenha.ai)' } })).json();
    const rate = fx?.chart?.result?.[0]?.meta?.regularMarketPrice;
    if (!(rate > 0)) throw new Error(`no ${ccy} rate`);
    const usd = Math.round(mcap / rate);
    if (usd > 10e12) throw new Error(`${(usd / 1e12).toFixed(1)}T even in USD`);
    console.log(`mcap ${symbol}: ${ccy} ${(mcap / 1e12).toFixed(1)}T at ${rate} -> $${(usd / 1e9).toFixed(0)}B`);
    return usd;
  } catch (e) {
    console.warn(`mcap ${symbol}: left out (${e.message})`);
    return null;
  }
}

const earnings = {};
let ok = 0, fail = 0;
for (const u of universe) {
  if (u.class !== 'us-stock') continue;
  try {
    // Next scheduled earnings date
    const ec = await (await fetch(`https://finnhub.io/api/v1/calendar/earnings?from=${today}&to=${to}&symbol=${u.symbol}&token=${TOKEN}`)).json();
    if (ec.error) throw new Error(`calendar/earnings: ${ec.error}`);
    const next = (ec.earningsCalendar || []).slice().sort((a, b) => a.date.localeCompare(b.date))[0];
    if (next) { u.nextEarnings = next.date; earnings[u.symbol] = { date: next.date, epsEst: num(next.epsEstimate), hour: next.hour || '' }; }
    else { delete u.nextEarnings; }
    await sleep(1100); // Finnhub free tier = 60 req/min; ~49 US stocks × 2 calls
    // Valuation ratios
    const mj = await (await fetch(`https://finnhub.io/api/v1/stock/metric?symbol=${u.symbol}&metric=all&token=${TOKEN}`)).json();
    if (mj.error) throw new Error(`stock/metric: ${mj.error}`);
    const m = mj.metric || {};
    const pb = num(m.pbAnnual ?? m.pbQuarterly ?? m.pbTTM);
    const roe = num(m.roeTTM ?? m.roeAnnual, 1);
    if (pb != null) u.pb = pb; if (roe != null) u.roe = roe;
    // Same call carries the valuation trio the seed hand-typed once and the
    // pipeline never refreshed. Live values or none: a stale P/E next to a
    // live price is worse than a dash.
    const pe = num(m.peTTM ?? m.peAnnual);
    const mcapM = num(m.marketCapitalization); // Finnhub reports millions
    const dy = num(m.dividendYieldIndicatedAnnual);
    if (pe != null) u.pe = pe; else delete u.pe;
    let mcap = mcapM != null ? Math.round(mcapM * 1e6) : null;
    if (mcap != null && mcap > 10e12) mcap = await inUsd(u.symbol, mcap);
    if (mcap != null) u.mcap = mcap; else delete u.mcap;
    if (dy != null) u.div = dy; else delete u.div;
    ok++;
    console.log(`ok   ${u.symbol.padEnd(6)} next=${u.nextEarnings || '-'} pb=${u.pb ?? '-'} roe=${u.roe ?? '-'}`);
    await sleep(1100); // Finnhub free tier = 60 req/min; ~49 US stocks × 2 calls
  } catch (e) { fail++; console.warn(`FAIL ${u.symbol}: ${e.message}`); }
}
earnings._fetchedAt = new Date().toISOString();
writeFileSync(EARN, JSON.stringify(earnings));
writeFileSync(join(DATA, 'universe.json'), JSON.stringify(universe, null, 0));
console.log(`done — ${ok} ok, ${fail} failed. earnings.json + universe.json updated`);
