// Fetch recent meaningful SEC filings per US-listed instrument from EDGAR
// (keyless). Writes src/data/filings.json = { SYMBOL: [{ form, date, url }], _fetchedAt }.
// SEC requires a descriptive User-Agent with contact info.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA = join(__dirname, '..', 'src', 'data');
const universe = JSON.parse(readFileSync(join(DATA, 'universe.json'), 'utf8'));

const UA = { 'User-Agent': 'AlfaCat/1.0 (agent@azenha.ai)' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Reports investors actually read; skip insider (4), 144, SD, etc.
const KEEP = new Set(['10-K', '10-Q', '8-K', '20-F', '6-K', '40-F', 'S-1']);

// ticker -> CIK
const tickJson = await (await fetch('https://www.sec.gov/files/company_tickers.json', { headers: UA })).json();
const CIK = {};
for (const k in tickJson) CIK[tickJson[k].ticker.toUpperCase()] = tickJson[k].cik_str;

const out = {};
let ok = 0, skip = 0;
for (const row of universe) {
  if (!['us-stock'].includes(row.class)) { skip++; continue; }
  const cik = CIK[row.symbol.toUpperCase()];
  if (!cik) { skip++; console.log(`--   ${row.symbol}: no CIK`); continue; }
  try {
    const j = await (await fetch(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, '0')}.json`, { headers: UA })).json();
    const r = j.filings.recent;
    const rows = [];
    for (let i = 0; i < r.form.length && rows.length < 5; i++) {
      if (!KEEP.has(r.form[i])) continue;
      const acc = r.accessionNumber[i].replace(/-/g, '');
      const doc = r.primaryDocument[i];
      const url = `https://www.sec.gov/Archives/edgar/data/${cik}/${acc}/${doc || ''}`;
      rows.push({ form: r.form[i], date: r.filingDate[i], url });
    }
    if (rows.length) { out[row.symbol] = rows; ok++; console.log(`ok   ${row.symbol.padEnd(6)} ${rows.map((x) => x.form).join(', ')}`); }
    else { skip++; }
    await sleep(160); // SEC allows ~10 req/s; stay polite
  } catch (e) {
    skip++;
    console.warn(`FAIL ${row.symbol}: ${e.message}`);
  }
}
out._fetchedAt = new Date().toISOString();
writeFileSync(join(DATA, 'filings.json'), JSON.stringify(out));
console.log(`done — ${ok} with filings, ${skip} skipped. filings.json written`);
