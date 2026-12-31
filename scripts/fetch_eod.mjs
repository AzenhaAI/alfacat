// Real EOD fetcher for AlfaCat. Reads the universe and pulls ~1y daily history
// per instrument from keyless public sources:
//   yahoo -> query1.finance.yahoo.com chart API  (US, ETF, FX, commodities, crypto)
//   moex  -> ISS API candles                      (Russian equities)
// Overwrites src/data/prices/<SYMBOL>.json and refreshes latest metrics in
// src/data/universe.json. Designed for a daily GitHub Action cron (commits JSON),
// same pattern as BullDozer's parsers.
//
// Usage: node scripts/fetch_eod.mjs           (all)
//        node scripts/fetch_eod.mjs AAPL BTC  (subset)
import { readFileSync, writeFileSync } from 'node:fs';
import { get as httpsGet } from 'node:https';
import { rootCertificates } from 'node:tls';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { enrich } from './metrics.mjs';
import { venueName } from './venue.mjs';
import { ytdChange } from './ytd.mjs';
import { yahooId } from './yahoo.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA = join(__dirname, '..', 'src', 'data');
const PRICES = join(DATA, 'prices');
const universe = JSON.parse(readFileSync(join(DATA, 'universe.json'), 'utf8'));

// Resolve [source, provider-id] per row — MOEX uses its own ticker as-is,
// everything else goes through Yahoo (yahooId derives the right suffix/format).
const specOf = (row) => row.class === 'moex' ? ['moex', row.symbol] : ['yahoo', yahooId(row)];

const only = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Identify the tool honestly. Claiming to be Chrome is what gets throttled:
// measured today against Yahoo's chart API, a browser User-Agent from a
// non-browser client draws a 429 by the third request at 2.5s spacing, while
// this string sustains ~1 req/s indefinitely. Same reason the SEC and
// Wikipedia fetchers already introduce themselves properly.
const UA = { 'User-Agent': 'AlfaCat/1.0 (personal markets workbench; contact agent@azenha.ai)' };

// Fetch JSON with retries (exponential backoff) and optional alternate URLs.
// Tries each url in order, then retries the whole list on failure.
async function getJSON(urls, tries = 3) {
  const list = Array.isArray(urls) ? urls : [urls];
  let lastErr;
  for (let t = 0; t < tries; t++) {
    for (const url of list) {
      try {
        const res = await fetch(url, { headers: UA });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
      } catch (e) { lastErr = e; }
    }
    await sleep(600 * (t + 1)); // 0.6s, 1.2s backoff between rounds
  }
  throw lastErr ?? new Error('fetch failed');
}

// MOEX ISS moved to a certificate from the Russian national CA (Russian
// Trusted Root CA, Ministry of Digital Development) around 20 Nov 2026. That
// root is in no public trust store, so every MOEX fetch failed TLS and the
// Russian names froze. It is trusted here for iss.moex.com only, next to the
// usual roots; every other request keeps the default store. The PEM is the
// one published on gosuslugi (gu-st.ru), SHA-256 D2:6D:2D:02:…:CA:8E:CF:31,
// valid to Feb 2032.
const MOEX_CA = [...rootCertificates,
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'certs', 'russian_trusted_root_ca.pem'), 'utf8')];
function moexGet(url) {
  return new Promise((resolve, reject) => {
    const req = httpsGet(url, { ca: MOEX_CA, headers: UA, timeout: 30000 }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`HTTP ${res.statusCode}`)); }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; });
      res.on('end', () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}
async function getMoexJSON(url, tries = 3) {
  let lastErr;
  for (let t = 0; t < tries; t++) {
    try { return await moexGet(url); } catch (e) { lastErr = e; }
    await sleep(600 * (t + 1));
  }
  throw lastErr;
}

async function yahoo(id, range = '1y', interval = '1d') {
  const path = `v8/finance/chart/${encodeURIComponent(id)}?range=${range}&interval=${interval}`;
  // query1 + query2 are independent Yahoo hosts — fall back between them.
  const j = await getJSON([`https://query1.finance.yahoo.com/${path}`, `https://query2.finance.yahoo.com/${path}`]);
  const r = j?.chart?.result?.[0];
  // Validate on the payload, never on the status. A ticker that does not exist
  // answers 200 with chart.error null, instrumentType MUTUALFUND, no bars and a
  // null currency — a status check would enrol it as a real instrument.
  if (!r?.timestamp) throw new Error('no data');
  // A missing currency is NOT the phantom-ticker signal it was written to be.
  // Phantoms answer with no bars at all, which the line above already catches;
  // meanwhile an index legitimately has no currency — it is a number, not a
  // price — and this check quietly froze the Euro Stoxx 50 for eight days while
  // Yahoo was returning perfectly good bars for it every single night.
  if (!r?.timestamp.length) throw new Error('no bars');
  // range=max silently downgrades daily to quarterly bars; anything that is not
  // the interval we asked for is a different series, not our series.
  if (r.meta.dataGranularity !== interval) throw new Error(`granularity ${r.meta.dataGranularity}`);
  const q = r.indicators.quote[0];
  const out = [];
  const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
  // A session's date is the exchange's own. Yahoo stamps a daily bar with the
  // moment the session opens, and Sydney opens at 23:00 UTC the evening before
  // while it is on summer time: from 5 October BHP.AX's session of 29 October
  // came stamped 28 October 23:00, every ASX close was published a day early,
  // and the live bar of the same session — stamped with its quote time — got
  // a date of its own. The exchange's offset from UTC fixes all three.
  const off = (r.meta?.gmtoffset ?? 0) * 1000;
  const localDay = (ms) => dayOf(ms + off);
  // Yahoo returns partial bars for indices — a real close alongside 0 for
  // open/high/low. `??` only catches null, so the zero reached Math.min and
  // published "52-week low: 0" for STOXX50 on a live page. Treat any
  // non-positive level as absent: no traded instrument prints a zero.
  const pos = (v) => (typeof v === 'number' && v > 0 ? v : null);
  // A day's high and low hold its open and close by definition. Mixed
  // sources break that: a quote-filled session takes its open from the first
  // hourly print and its range from the quote (CVX open 232.92 over a high of
  // 232.91, BRBY.L close under its low), and Yahoo's own FX and Korean bars
  // do it too. Widen the range rather than publish an impossible candle.
  const bar = (t, o, h, l, c, v) => [t, o, Math.max(h, o, c), Math.min(l, o, c), c, v];
  const holes = new Map(); // day -> Yahoo's own timestamp for that day's bar
  for (let i = 0; i < r.timestamp.length; i++) {
    const c = q.close[i];
    if (c == null) {
      // A gap in the last week is not a holiday: holidays are simply absent
      // from the timestamp list. It is a bar Yahoo has opened and not filled.
      if (i >= r.timestamp.length - 6) holes.set(localDay(r.timestamp[i] * 1000), r.timestamp[i] * 1000);
      continue;
    }
    out.push(bar(r.timestamp[i] * 1000, pos(q.open[i]) ?? c, pos(q.high[i]) ?? c, pos(q.low[i]) ?? c, c, q.volume[i] ?? 0));
  }

  // meta.currentTradingPeriod.regular is the session Yahoo considers current.
  // Bitcoin's runs 00:00-23:59, gold futures' 04:00-03:59 and EUR/USD's
  // 23:00-22:59: longer than a working day means a market that never closes.
  const reg = r.meta?.currentTradingPeriod?.regular;
  const SESSION_MAX = 20 * 3600;
  const now = Date.now() / 1000;
  const hasBell = !!reg && reg.end - reg.start < SESSION_MAX;

  // Fill the session Yahoo's daily series has not written yet.
  //
  // For European venues the daily array lags Yahoo's own quote by one to three
  // sessions: the timestamp is in place and every level is null, while
  // meta.regularMarketPrice already holds the closing-auction print. Measured
  // on 9 September for ADS.DE — daily bars for 09-07 and 09-08 null, meta
  // 147.85 at 15:38 UTC on 09-08, Google Finance previous close 147.85.
  // Skipping nulls as holidays therefore published Europe one session behind
  // every night from 27 August on, and nobody could tell from the run: the
  // rows updated, only to yesterday.
  //
  // The quote is exact, so it is the only thing used for the close, high, low
  // and volume of that session — after its bell, and only for the session
  // the quote describes. Hourly bars were tried and rejected: they aggregate
  // to 147.50 for that day because the closing auction is not among them, and
  // their volume adds up to less than half of the day's. Just the open comes
  // from the first hourly bar, which is the opening print itself. Any earlier
  // hole is left as it is here; the main loop refills it from the file this
  // job wrote the night before, and Yahoo's own value replaces both once it
  // arrives. A 24-hour market has no such lag, and its day is not a UTC date.
  const m = r.meta ?? {};
  const quoteDay = m.regularMarketTime ? localDay(m.regularMarketTime * 1000) : null;
  // "After the bell" cannot be read as now >= reg.end alone: once a session
  // closes, Yahoo's currentTradingPeriod already describes the next one, so at
  // 23:20 UTC on 10 September reg.end was 15:30 on the 11th and every
  // European close was judged "not yet" — the fix from the 9th had only been
  // seen to work on a daytime rerun, where the quote was yesterday's. A quote
  // is done when its day is over, or when now is outside the session Yahoo
  // calls current, on either side of it.
  // A quote taken in the hour before the bell is the pre-open auction of the
  // session Yahoo calls current, not the close of the one before: Hong Kong at
  // 01:20 UTC.
  const preOpen = hasBell && m.regularMarketTime >= reg.start - 3600 && now < reg.end;
  const quoteDone = quoteDay && !preOpen && (quoteDay < localDay(Date.now()) || (hasBell && (now >= reg.end || now < reg.start)));
  if (hasBell && quoteDone && holes.has(quoteDay) && pos(m.regularMarketPrice)) {
    const c = m.regularMarketPrice;
    let open = null;
    try {
      const hp = `v8/finance/chart/${encodeURIComponent(id)}?range=5d&interval=1h`;
      const hr = (await getJSON([`https://query1.finance.yahoo.com/${hp}`, `https://query2.finance.yahoo.com/${hp}`]))?.chart?.result?.[0];
      const hq = hr?.indicators?.quote?.[0];
      for (let i = 0; hr?.timestamp && i < hr.timestamp.length; i++) {
        if (localDay(hr.timestamp[i] * 1000) === quoteDay && pos(hq.open[i])) { open = hq.open[i]; break; }
      }
    } catch (e) { console.warn(`     ${id}: no hourly bars for the open (${e.message})`); }
    out.push(bar(holes.get(quoteDay), open ?? c, pos(m.regularMarketDayHigh) ?? c, pos(m.regularMarketDayLow) ?? c, c, m.regularMarketVolume ?? 0));
    out.sort((x, y) => x[0] - y[0]);
    holes.delete(quoteDay);
    console.log(`     ${id}: ${quoteDay} taken from the quote (${c} at ${new Date(m.regularMarketTime * 1000).toISOString().slice(11, 16)} UTC)${open ? '' : ', open unknown'}`);
  }
  // A round-the-clock market lags the same way: at 03:35 UTC on 30 October
  // Bitcoin's bar for the 29th was still null while the 30th's live bar was
  // in, and the quote describes the 30th. With no bell there is no closing
  // auction either, so the finished day's hourly bars add up to the day
  // itself: first open, highest high, lowest low, last close. A day with
  // fewer than 20 of its 24 hours is left as a hole.
  if (reg && !hasBell && holes.size) {
    const done = [...holes.values()].filter((t) => t < reg.start * 1000);
    if (done.length) {
      try {
        const hp = `v8/finance/chart/${encodeURIComponent(id)}?range=7d&interval=1h`;
        const hr = (await getJSON([`https://query1.finance.yahoo.com/${hp}`, `https://query2.finance.yahoo.com/${hp}`]))?.chart?.result?.[0];
        const hq = hr?.indicators?.quote?.[0];
        for (const t of done) {
          const hrs = [];
          for (let i = 0; hr?.timestamp && i < hr.timestamp.length; i++) {
            const s = hr.timestamp[i];
            if (s * 1000 >= t && s * 1000 < t + 86400000 && pos(hq.close[i])) hrs.push(i);
          }
          if (hrs.length < 20) continue;
          const c = hq.close[hrs.at(-1)];
          const o = pos(hq.open[hrs[0]]) ?? c;
          const h = Math.max(...hrs.map((i) => pos(hq.high[i]) ?? hq.close[i]));
          const l = Math.min(...hrs.map((i) => pos(hq.low[i]) ?? hq.close[i]));
          out.push(bar(t, o, h, l, c, hrs.reduce((a, i) => a + (hq.volume[i] ?? 0), 0)));
          holes.delete(localDay(t));
          console.log(`     ${id}: ${dayOf(t + 12 * 3600000)} built from ${hrs.length} hourly bars (close ${c})`);
        }
        out.sort((x, y) => x[0] - y[0]);
      } catch (e) { console.warn(`     ${id}: no hourly bars for a missing day (${e.message})`); }
    }
  }

  // Drop a bar for a session that has not finished.
  //
  // Yahoo returns today's partial bar as if it were a close, and this job has
  // been run before the US bell more than once — on 26 August it fetched at
  // 18:51 UTC against a session ending at 20:00, so the site published a
  // mid-afternoon price under the label "close 2026-08-26". A price is either
  // a close or it is not; there is no honest way to show a half-finished one
  // on a page that says end-of-day.
  //
  // Where there is a bell: if now falls inside the current session and the
  // last bar belongs to that same day, the bar is still being written.
  //
  // Where there is none: there is no closing price to wait for, and at the
  // scheduled hour the day's bar is nearly whole — that first version of this
  // guard threw away the newest bar on every run and walked crypto two days
  // into the past. But a rerun at 05:33 UTC on 9 September published five
  // hours of Bitcoin as "close 2026-09-09". So the current session's bar is
  // kept once most of it has been traded and dropped before that: 21:30 UTC
  // is 90% of a Bitcoin day, 94% of a forex day and 73% of a futures day.
  const DAY_DONE = 0.7;
  if (reg && out.length) {
    const last = out.at(-1)[0] / 1000;
    if (hasBell) {
      // Every bar of the current session while it is not over — before the
      // bell too, since a pre-open auction prints, and both of Yahoo's bars
      // for it (the one at the open and the live one). A run that slipped
      // past midnight UTC published Sydney and Hong Kong mid-session as closes.
      const sessionDay = localDay(reg.start * 1000);
      let dropped = 0;
      while (out.length && now < reg.end && localDay(out.at(-1)[0]) === sessionDay) { out.pop(); dropped++; }
      if (dropped) console.log(`     ${id}: dropped an unfinished session`);
    } else if (last >= reg.start && (now - reg.start) / (reg.end - reg.start) < DAY_DONE) {
      out.pop();
      console.log(`     ${id}: dropped a day that is mostly still ahead`);
    }
  }
  // Date a round-the-clock session by the day that holds most of it.
  //
  // Yahoo stamps a bar with the moment its session opens, and a forex day
  // opens at 23:00 UTC the evening before: the session that ran through
  // 8 September and closed at 22:59 that night carries the stamp 7 September,
  // 23:00. Published as it came, every pair was labelled a day early — on
  // 9 September the board said "EUR/USD as of 09-07" for the close of 09-08.
  // A bar that starts at 23:00 belongs to the next date; one that starts at
  // 04:00 (futures) or 00:00 (crypto) belongs to its own. Moving the stamp
  // twelve hours forward and keeping the date picks the majority day in all
  // three cases, and daily bars are then stamped at midnight UTC like any
  // other daily series. Done after the guard above, which reasons in Yahoo's
  // own stamps.
  //
  // The current session is the exception to "stamped at its open": Yahoo
  // sends it twice, an empty bar at the open and a live one stamped with the
  // quote's own time — 20:25 on 11 September for the forex day that opened
  // at 23:00 the night before. Twelve hours on from 20:25 is the 12th, and
  // that is what the board said for EUR/USD on a Friday evening. So the
  // stamp is first walked back to the open of the session that holds it,
  // using the current session as the clock, and only then moved forward.
  if (hasBell) {
    // Stamped at midnight UTC of the exchange's date, like every other daily
    // series; two bars for one session (the open and the live one after the
    // bell) keep the later.
    for (const b of out) b[0] = Date.parse(localDay(b[0]));
    for (let i = out.length - 2; i >= 0; i--) if (out[i][0] === out[i + 1][0]) out.splice(i, 1);
  }
  if (reg && !hasBell) {
    // Sessions here repeat every calendar day (Yahoo's end is 22:59 or
    // 23:59, a minute short), so the step is a day, phased at reg.start.
    // A stamp past the current session's end is a late tick, not a new
    // session: USD/RUB printed at 23:22 UTC on Friday 11 September, twenty
    // minutes after the week's session closed, and was filed under Saturday.
    // No session later than the one Yahoo calls current exists yet.
    // Phased at today's open, a session stamped an hour earlier is one that
    // opened under summer time: London's midnight is 23:00 UTC from March to
    // October and 00:00 after, and flooring those stamps to today's 00:00
    // phase filed every FX session from 29 March to 23 October a day early
    // (Friday's under Thursday, Monday's under Sunday). A stamp within the
    // hour before a boundary belongs to the session that boundary opens.
    const DAY = 86400000, HOUR = 3600000, start = reg.start * 1000;
    const openOf = (ms) => {
      if (ms >= start) return start;
      const r = (((ms - start) % DAY) + DAY) % DAY;
      return ms - r + (r >= DAY - HOUR ? DAY : 0);
    };
    for (const b of out) b[0] = Date.parse(dayOf(openOf(b[0]) + 12 * 3600000));
    // Two bars for one session — the open and the live one — keep the later.
    for (let i = out.length - 2; i >= 0; i--) if (out[i][0] === out[i + 1][0]) out.splice(i, 1);
  }
  if (!out.length) throw new Error('no finished sessions');

  // 260 caps a trading year; weekly 10y needs ~520 bars. A market open every
  // day needs a calendar year: 260 bars of Bitcoin reached back to February,
  // and its "52-week" range and year-to-date change went with them.
  const yearBars = out.filter((b) => b[0] >= Date.now() - 366 * 86400000).length;
  return { ohlc: out.slice(interval === '1wk' ? -530 : -Math.max(260, yearBars)), meta: r.meta, holes: hasBell ? [...holes.keys()] : [] };
}
async function moex(id) {
  const from = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
  const url = `https://iss.moex.com/iss/engines/stock/markets/shares/securities/${id}/candles.json?interval=24&from=${from}`;
  const j = await getMoexJSON(url);
  const cols = j.candles.columns;
  const iO=cols.indexOf('open'),iC=cols.indexOf('close'),iH=cols.indexOf('high'),iL=cols.indexOf('low'),iV=cols.indexOf('volume'),iVal=cols.indexOf('value'),iB=cols.indexOf('begin');
  // MOEX trades weekends too now, so 260 candles covered nine months and the
  // "1Y" chart and year-to-date change came up short: keep a calendar year.
  const yearAgo = new Date(Date.now() - 366 * 86400000).toISOString().slice(0, 10);
  const inYear = j.candles.data.filter((r) => String(r[iB]).slice(0, 10) >= yearAgo).length;
  const rows = j.candles.data.slice(-Math.max(260, inYear));
  // ISS returns today's candle while today is still being traded — the
  // morning session opens at 06:50 Moscow — with `end` at the last trade so
  // far. The scheduled run lands after midnight Moscow, when the candle that
  // begins "today" is yesterday's finished day; a daytime rerun would publish
  // two hours of trading as a close. A candle for the current Moscow date is
  // dropped unless the evening session has ended (23:50 Moscow).
  const msk = new Date(Date.now() + 3 * 3600000);
  const mskDay = msk.toISOString().slice(0, 10);
  const lastBegin = rows.at(-1)?.[iB]?.slice(0, 10);
  if (lastBegin === mskDay && (msk.getUTCHours() * 60 + msk.getUTCMinutes()) < 23 * 60 + 55) {
    rows.pop();
    console.log(`     ${id}: dropped a day still being traded in Moscow`);
  }
  const ohlc = rows.map((r) => [Date.parse(r[iB]), r[iO], r[iH], r[iL], r[iC], r[iV]]);
  // Daily turnover in RUB, parallel to ohlc — lets us derive VWAP = value / volume.
  const values = rows.map((r) => r[iVal]);
  return { ohlc, values };
}
const FETCH = { yahoo, moex };

// Yahoo's limiter is a token bucket: a burst is tolerated, a sustained rate is
// not, and the ceiling moves. A fixed sleep that worked for 118 symbols is a
// gamble at 1315, so the pace backs off on throttling and never speeds up again
// within a run. Measured today: ~1.2s sustains indefinitely from one address.
let pace = 400;
let throttled = 0;
let okN = 0, failN = 0;
for (const row of universe) {
  if (only.length && !only.includes(row.symbol)) continue;
  const [src, id] = specOf(row);
  try {
    const { ohlc, values, meta, holes } = await FETCH[src](id);
    if (!ohlc.length) throw new Error('empty');

    // Two markets quote in minor units. London prints Shell at 3448 GBp, meaning
    // GBP 34.48; CBOT prints wheat at 697.5 USX, meaning USD 6.975 per bushel —
    // which is why Wheat has been sitting on a public page at "$699.50" for a
    // crop that costs about seven dollars a bushel. Convert at ingest, not at
    // render: the raw number is what alert thresholds and the position sizer
    // compare against, so a display-only fix leaves the arithmetic wrong.
    const MINOR = { GBp: 'GBP', USX: 'USD', ZAc: 'ZAR', ILA: 'ILS' };
    const major = MINOR[meta?.currency];
    if (major) {
      for (const b of ohlc) { b[1] /= 100; b[2] /= 100; b[3] /= 100; b[4] /= 100; }
      row.ccy = major;
    } else if (meta?.currency) {
      row.ccy = meta.currency;
    }
    // Always prefer the venue name Yahoo reports. The constituent lists carry
    // placeholders ("Euronext/XETRA", "NYSE/NASDAQ") and taking those whenever
    // they lacked a slash split single venues in two: ASML.AS landed under
    // "Amsterdam" because it is also in the EURO STOXX list, while ABN.AS
    // stayed "Euronext Amsterdam" — same exchange, two filter chips, each
    // hiding half the rows from the other.
    // Sessions Yahoo has still not written but this job already published —
    // from the quote on the night they closed. Kept until Yahoo's own bar
    // arrives, which then wins by simply not being a hole any more.
    if (holes?.length) {
      let prevBars = [];
      try { prevBars = JSON.parse(readFileSync(join(PRICES, `${row.symbol}.json`), 'utf8')).ohlc ?? []; } catch {}
      const kept = [];
      for (const day of holes) {
        const pb = prevBars.find((b) => new Date(b[0]).toISOString().slice(0, 10) === day);
        if (pb) { ohlc.push(pb); kept.push(day); }
      }
      if (kept.length) {
        ohlc.sort((x, y) => x[0] - y[0]);
        console.log(`     ${row.symbol}: kept ${kept.join(', ')} from last night's file`);
      }
      const gone = holes.filter((d) => !kept.includes(d));
      if (gone.length) console.log(`     ${row.symbol}: no close yet for ${gone.join(', ')}`);
    }
    row.exch = venueName(row.class, meta?.fullExchangeName, row.exch);
    if (meta?.longName && (!row.name || row.name === row.symbol)) row.name = meta.longName;

    // Yahoo returns float64 noise (226.27000427246094 for a $226.27 close), which
    // is 96 bytes a bar across 1300 files. Round to the series' own precision —
    // a flat 2dp would distort DOGE by 6.6%, which is fabricating a price.
    const lo = Math.min(...ohlc.map((b) => b[4]).filter((v) => v > 0));
    const dp = lo < 1 ? 6 : lo < 10 ? 4 : 2;
    for (const b of ohlc) for (let k = 1; k <= 4; k++) b[k] = +b[k].toFixed(dp);
    // Previous-session summary — the honest EOD stand-in for an order book.
    // VWAP (value/volume) is the day's volume-weighted average price.
    // Only MOEX exposes turnover, so VWAP/turnover are MOEX-only; O/H/L/C/V is universal.
    const lb = ohlc.at(-1), turnover = values ? values.at(-1) : null;
    const session = {
      date: new Date(lb[0]).toISOString().slice(0, 10),
      o: lb[1], h: lb[2], l: lb[3], c: lb[4], vol: lb[5],
      turnover: turnover ?? null,
      vwap: turnover && lb[5] ? +(turnover / lb[5]).toFixed(lb[4] < 5 ? 4 : 2) : null,
    };
    writeFileSync(join(PRICES, `${row.symbol}.json`), JSON.stringify({ symbol: row.symbol, ccy: row.ccy, source: src, ohlc, session }));
    const c = ohlc.map((r) => r[4]);
    const last = c.at(-1), prev = c.at(-2);
    // Cents are not enough for a price under a dollar: DOGE at 0.04698 read 0.05.
    row.price = +last.toFixed(last < 1 ? 6 : last < 10 || row.class === 'fx' ? 4 : 2);
    row.chg1d = +(((last - prev) / prev) * 100).toFixed(2);
    // Index membership churns, so the book now admits recent listings. A move
    // measured over 47 bars is not a year's move; label nothing we cannot back.
    row.bars = ohlc.length;
    // From the previous year's last close — see scripts/ytd.mjs.
    const ytd = ytdChange(ohlc);
    if (ytd != null) row.chgYTD = ytd;
    else delete row.chgYTD;
    row.asof = new Date(ohlc.at(-1)[0]).toISOString().slice(0, 10);
    // The day of the source's own last quote, kept apart from ours: when the
    // two agree and both are old, the source has stopped, not this job.
    if (meta?.regularMarketTime) row.srcAsof = new Date(meta.regularMarketTime * 1000).toISOString().slice(0, 10);
    else delete row.srcAsof;
    // The quote time alone can lie: Paramount Skydance's said 22 October while
    // every session from 19 October on came back as an empty bar, so the guard
    // below blamed this job for a source that had stopped. A session the source
    // lists without a close, newer than our last bar, is the source's own gap.
    const blank = holes?.length ? holes.filter((d) => d > row.asof && !ohlc.some((x) => new Date(x[0]).toISOString().slice(0, 10) === d)).at(-1) : null;
    if (blank) row.srcBlank = blank;
    else delete row.srcBlank;
    delete row.sample;
    okN++;
    console.log(`ok   ${row.symbol.padEnd(7)} ${src.padEnd(5)} ${ohlc.length} bars -> ${row.price}`);
    await sleep(src === 'yahoo' ? pace : 250);
  } catch (e) {
    if (/HTTP 429/.test(e.message)) {
      throttled++;
      pace = Math.min(pace * 1.3, 4000);
      console.warn(`throttled on ${row.symbol} — pace now ${pace | 0}ms`);
      await sleep(pace * 4);
    }
    failN++;
    console.warn(`FAIL ${row.symbol}: ${e.message} (keeping previous data)`);
  }
}
// --- Long history for the News chart's 10Y window: weekly bars for the
// benchmark lines only. Per-ticker files stay at 1y so the app payload
// doesn't balloon; the composites can't honestly stretch back a decade
// (membership drift), so they simply have no long series.
import { mkdirSync } from 'node:fs';
const PRICES_LONG = join(DATA, 'prices_long');
mkdirSync(PRICES_LONG, { recursive: true });
const LONG_SYMBOLS = ['VOO', 'QQQ', 'GLD', 'BTC', 'WTI', 'WHEAT'];
for (const sym of LONG_SYMBOLS) {
  const row = universe.find((u) => u.symbol === sym);
  if (!row) continue;
  try {
    const { ohlc } = await yahoo(yahooId(row), '10y', '1wk');
    writeFileSync(join(PRICES_LONG, `${sym}.json`), JSON.stringify({ symbol: sym, ohlc }));
    console.log(`ok   ${sym.padEnd(7)} 10y   ${ohlc.length} weekly bars`);
    await sleep(400);
  } catch (e) {
    console.warn(`FAIL ${sym} 10y: ${e.message} (keeping previous long data)`);
  }
}

enrich(universe, PRICES); // 52w range, % from high, MA50 distance, beta vs SPY
// A day's change belongs to the day. A row whose source has stopped — PSKY
// last printed on 22 October, QRVO on 5 October — still carried the move of
// its final session, and stood a week later at the top of "Best today" and
// in a basket's "who moved it today". Past a long weekend it has no change
// for today; its price and history stay.
{
  const newestDay = universe.reduce((m, r) => (r.asof && r.asof > m ? r.asof : m), '');
  for (const r of universe) {
    if (r.asof && newestDay && (Date.parse(newestDay) - Date.parse(r.asof)) / 86400000 > 4) r.chg1d = null;
  }
}
writeFileSync(join(DATA, 'universe.json'), JSON.stringify(universe, null, 0));

// USD/RUB reference rate (not a tradable instrument — used only to convert
// RUB-denominated MOEX positions into the portfolio's USD grand total).
let usdRub = null;
try {
  const rub = await yahoo('RUB=X');
  usdRub = +rub.ohlc.at(-1)[4].toFixed(2);
  console.log(`ok   USDRUB  yahoo rate -> ${usdRub}`);
} catch (e) {
  try { usdRub = JSON.parse(readFileSync(join(DATA, 'meta.json'), 'utf8')).usdRub ?? null; } catch {}
  console.warn(`FAIL USDRUB: ${e.message} (keeping previous ${usdRub})`);
}

// USD rates for quote currencies the book trades in but carries no FX row
// for. Without them the portfolio left Korean and Singapore positions out of
// its totals in silence. Same rule as USDRUB: a failed night keeps the last
// good rate instead of blanking it.
const FX_REF = { KRW: 'KRW=X', SGD: 'SGD=X' };
const prevRef = (() => { try { return JSON.parse(readFileSync(join(DATA, 'meta.json'), 'utf8')).fxRef ?? {}; } catch { return {}; } })();
const fxRef = {};
for (const [ccy, id] of Object.entries(FX_REF)) {
  try {
    const r = await yahoo(id);
    fxRef[ccy] = +r.ohlc.at(-1)[4].toPrecision(6);
    console.log(`ok   USD${ccy}  yahoo rate -> ${fxRef[ccy]}`);
  } catch (e) {
    fxRef[ccy] = prevRef[ccy] ?? null;
    console.warn(`FAIL USD${ccy}: ${e.message} (keeping previous ${fxRef[ccy]})`);
  }
}

// The rate above only catches a bad night. It cannot catch one symbol failing
// every night forever, which is the failure that actually happened: the Euro
// Stoxx 50 was rejected on a technicality for eight days while 1,316 rows
// around it updated fine, and every run looked healthy because 1/1317 is 0.08%.
//
// A row that keeps its previous data is not an error at the moment it happens —
// it is better than a hole. It becomes an error when it persists. So the gate
// is on age, not on the failure itself: publishing is refused while any
// instrument is further behind the newest close than a long weekend explains.
const STALE_AFTER = 5; // days: covers a weekend plus a public holiday
const newest = universe.reduce((m, r) => (r.asof && r.asof > m ? r.asof : m), '');
const behind = universe
  .filter((r) => r.asof && (Date.parse(newest) - Date.parse(r.asof)) / 86400000 > STALE_AFTER);
// Two different failures wear the same date. If the source's own quote is as
// old as our last bar, Yahoo has stopped writing that symbol — Leggett & Platt
// and Helix sat on 26 August and 1 September at the source while both kept
// trading on the NYSE — and rerunning this job cannot change that. Those are
// listed for the banner and logged as a warning; the error is reserved for a
// symbol the source still updates and this job somehow does not.
const atSource = (r) => (r.srcAsof && r.srcAsof <= r.asof) || (r.srcBlank && r.srcBlank > r.asof);
const sourceStale = behind.filter(atSource).map((r) => `${r.symbol} (${r.asof})`);
const stuck = behind.filter((r) => !atSource(r)).map((r) => `${r.symbol} (${r.asof})`);
// A month of silence at the source is a delisting or a takeover, not a lag:
// Leggett & Platt and Helix had shown their last August price for weeks with
// a dash for the day. Such rows stay in the book — their pages and history
// are still true — but are marked retired, and the lists that rank today's
// moves (Screener, movers, heatmap, theme baskets) leave them out.
const RETIRE_AFTER = 30; // days
for (const r of universe) {
  const gone = r.asof && atSource(r) && (Date.parse(newest) - Date.parse(r.asof)) / 86400000 > RETIRE_AFTER;
  if (gone) r.retired = true;
  else delete r.retired;
}
// universe.json was written above, before the flags existed; write it again.
writeFileSync(join(DATA, 'universe.json'), JSON.stringify(universe, null, 0));
if (sourceStale.length) {
  console.warn(`::warning::${sourceStale.length} instrument(s) are stale at the source itself: ${sourceStale.join(', ')}`);
}
//
// It does NOT exit here. Refusing to publish would punish the 1,316 rows that
// updated correctly for the sake of one that did not — and a symbol can stop
// legitimately, by delisting or a week-long market closure, which would then
// block every future refresh until someone noticed. The list is recorded and
// the run is marked red by a separate step after the data has shipped.
if (stuck.length) {
  console.error(
    `::error::${stuck.length} instrument(s) have not updated in more than ${STALE_AFTER} days ` +
    `while the book reached ${newest}: ${stuck.slice(0, 12).join(', ')}` +
    (stuck.length > 12 ? ` and ${stuck.length - 12} more` : '') +
    '. Something is rejecting them every night — fix the cause rather than rerunning.',
  );
} else {
  console.log(`freshness — newest close ${newest}, nothing stuck beyond ${STALE_AFTER} days`);
}

// Freshness metadata surfaced on the site (last update + newest bar date + status).
const newestAsof = universe.reduce((m, r) => (r.asof && r.asof > m ? r.asof : m), '');
// A run limited to a few symbols must not describe itself as a run over the
// book. Fetching two currency pairs by hand once left meta.json saying
// "ok: 2, failed: 0", which reads as a universe of two instruments and would
// have told the site's freshness banner that all was well.
const prev = (() => { try { return JSON.parse(readFileSync(join(DATA, 'meta.json'), 'utf8')); } catch { return {}; } })();
const partial = only.length > 0;
writeFileSync(join(DATA, 'meta.json'), JSON.stringify({
  generatedAt: new Date().toISOString(),
  latestBar: newestAsof,
  ok: partial ? (prev.ok ?? null) : okN,
  failed: partial ? (prev.failed ?? null) : failN,
  // Instruments that stopped updating rather than merely lagging a session.
  // Written whether empty or not, so an absent key means an old meta.json
  // rather than a clean run.
  // A partial run keeps the last full run's list, minus any name it has just
  // brought back: it may clear an entry, never add one.
  stuck: partial ? (prev.stuck ?? []).filter((e) => stuck.includes(e)) : stuck,
  sourceStale: partial ? (prev.sourceStale ?? []) : sourceStale,
  ...(partial ? { partialRun: { symbols: only, ok: okN, failed: failN } } : {}),
  usdRub,
  // Units of each currency per 1 USD (USDKRW, USDSGD).
  fxRef,
  sources: ['Yahoo Finance', 'MOEX ISS', 'Finnhub'],
}, null, 2));
console.log(`done — ${okN} ok, ${failN} failed, ${throttled} throttled. universe.json + meta.json refreshed`);

// At 118 hand-checked rows a couple of failures were obvious in the log. At
// 1315 a feed that quietly stopped resolving a third of the book looks exactly
// like a good night, because every failed symbol keeps its previous price and
// the site publishes yesterday's numbers under today's date. Fail loudly.
const rate = okN + failN ? failN / (okN + failN) : 0;
if (rate > 0.1) {
  console.error(`::error::${failN} of ${okN + failN} symbols failed (${(rate * 100).toFixed(1)}%) — refusing to call this a good run`);
  process.exit(1);
}

