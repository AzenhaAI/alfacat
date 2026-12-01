// Derived per-instrument metrics computed from the price series (keyless):
// 52-week high/low, % below 52w high, distance from 50-day MA, beta vs SPY.
// Shared by seed.mjs and fetch_eod.mjs — call enrich(universe, PRICES) after
// price files are written; it mutates universe rows in place.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;

// World indices whose session closes before New York opens — same reasoning as
// the per-row `region` check, but these rows predate the region field.
const ASIA_INDEX = new Set(['HSI', 'N225', 'SHCOMP']);

export function enrich(universe, PRICES) {
  const load = (sym) => { try { return JSON.parse(readFileSync(join(PRICES, `${sym}.json`), 'utf8')).ohlc || []; } catch { return []; } };

  // SPY daily returns keyed by calendar day (bar timestamps differ across feeds)
  const day = (t) => new Date(t).toISOString().slice(0, 10);
  const spy = load('SPY');
  const spyRet = new Map();
  for (let i = 1; i < spy.length; i++) spyRet.set(day(spy[i][0]), (spy[i][4] - spy[i - 1][4]) / spy[i - 1][4]);

  for (const u of universe) {
    const o = load(u.symbol);
    if (!o.length) continue;
    const closes = o.map((r) => r[4]), last = closes.at(-1);
    // Guard the range against partial bars already committed before the
    // fetcher learned to reject them (see fetch_eod.mjs) — one zero low
    // silently becomes the year's low.
    const highs = o.map((r) => r[2]).filter((v) => v > 0);
    const lows = o.map((r) => r[3]).filter((v) => v > 0);
    if (!highs.length || !lows.length) continue;
    const hi = Math.max(...highs), lo = Math.min(...lows);
    const dp = u.class === 'fx' ? 4 : 2;
    // Index membership churns, so recent listings now reach this code with a
    // few weeks of history. A 47-bar range is not a 52-week range, and naming
    // it one is the frozen-number failure in a different costume.
    if (o.length >= 200) {
      u.hi52 = +hi.toFixed(dp);
      u.lo52 = +lo.toFixed(dp);
      u.fromHi = +(((last - hi) / hi) * 100).toFixed(1);
    } else {
      delete u.hi52; delete u.lo52; delete u.fromHi;
    }
    const ma50 = closes.slice(-50).reduce((s, v) => s + v, 0) / Math.min(50, closes.length);
    u.ma50dist = +(((last - ma50) / ma50) * 100).toFixed(1);

    // RSI from the real committed closes. The seeded value was computed once
    // from a generated series and never refreshed — the screener showed RSI 29
    // for a symbol whose real RSI was 45.
    //
    // Wilder's smoothed version, which is what "RSI(14)" means everywhere and
    // what the app's chart already drew (lib/indicators.dart). This used to sum
    // the last fourteen changes with no smoothing, so the same instrument read
    // 45 in the web screener and 67 on the app's chart — one name, two numbers,
    // and no way for a reader to tell which was broken. Measured gaps at the
    // time: MSFT 22 points, WHEAT 10, BTC 8.
    const RSI_N = 14;
    if (closes.length > RSI_N) {
      let gain = 0, loss = 0;
      for (let i = 1; i <= RSI_N; i++) {
        const d = closes[i] - closes[i - 1];
        if (d > 0) gain += d; else loss -= d;
      }
      gain /= RSI_N; loss /= RSI_N;
      for (let i = RSI_N + 1; i < closes.length; i++) {
        const d = closes[i] - closes[i - 1];
        gain = (gain * (RSI_N - 1) + Math.max(d, 0)) / RSI_N;
        loss = (loss * (RSI_N - 1) + Math.max(-d, 0)) / RSI_N;
      }
      u.rsi = loss === 0 ? 100 : Math.round(100 - 100 / (1 + gain / loss));
    }

    // Valuation ratios have a live source only for US stocks (Finnhub in
    // fetch_earnings). Everything else would carry the seeded constants
    // forever — a dash is honest, a frozen ratio is not.
    if (u.class !== 'us-stock') { delete u.pe; delete u.mcap; delete u.div; }
    // Finnhub reports market cap in the company's *reporting* currency, not
    // USD. For a foreign issuer with a US listing (TSM files in TWD) that
    // lands a figure ~30x too large next to a USD price — it made TSM half
    // the heatmap and the top of every mcap sort. No company is worth $10T,
    // so treat anything above that as the currency mix-up it is and show a
    // dash instead of a wrong number.
    if (u.mcap != null && u.mcap > 10e12) {
      console.warn(`mcap  ${u.symbol}: ${(u.mcap / 1e12).toFixed(1)}T is implausible — dropping (currency mismatch?)`);
      delete u.mcap;
    }

    if (u.symbol === 'SPY') { u.beta = 1; continue; }
    // Non-synchronous trading. Tokyo's day-D close lands at 06:00 UTC; the S&P's
    // day-D session opens at 13:30 UTC. Regressing them on the same calendar
    // date asks how Tokyo reacted to news it had not heard yet, and the existing
    // rows show exactly that gradient: HSI 0.13 and N225 0.40 against DAX 0.65
    // and STOXX50 0.67, where Europe is still open when New York opens. Compare
    // an Asian day against the PREVIOUS US session instead — the standard
    // correction — rather than publishing ~400 plausible, wrong betas.
    const lagged = u.region === 'asia' || ASIA_INDEX.has(u.symbol);
    const prevDay = (t) => new Date(t - 86400000).toISOString().slice(0, 10);
    const key = lagged ? prevDay : day;
    const xs = [], ys = [];
    for (let i = 1; i < o.length; i++) {
      const r = spyRet.get(key(o[i][0]));
      if (r !== undefined) { xs.push(r); ys.push((o[i][4] - o[i - 1][4]) / o[i - 1][4]); }
    }
    u.betaLagged = lagged || undefined;
    if (xs.length > 20) {
      const mx = avg(xs), my = avg(ys);
      let cov = 0, varx = 0;
      for (let i = 0; i < xs.length; i++) { cov += (xs[i] - mx) * (ys[i] - my); varx += (xs[i] - mx) ** 2; }
      u.beta = varx ? +(cov / varx).toFixed(2) : null;
    } else u.beta = null;
  }
}
