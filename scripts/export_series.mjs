// Export slim close-price series to public/series/<SYM>.json so the client
// (Compare page) can fetch them at runtime. src/data/prices holds full OHLCV
// build inputs that aren't served; this writes { d:[dates], c:[closes] } —
// small, one file per instrument, fetched on demand.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PRICES = join(__dirname, '..', 'src', 'data', 'prices');
const OUT = join(__dirname, '..', 'public', 'series');
mkdirSync(OUT, { recursive: true });

let n = 0;
for (const f of readdirSync(PRICES)) {
  if (!f.endsWith('.json')) continue;
  const { symbol, ohlc } = JSON.parse(readFileSync(join(PRICES, f), 'utf8'));
  if (!ohlc?.length) continue;
  const d = ohlc.map((r) => new Date(r[0]).toISOString().slice(0, 10));
  const c = ohlc.map((r) => r[4]);
  writeFileSync(join(OUT, `${symbol}.json`), JSON.stringify({ d, c }));
  n++;
}
console.log(`exported ${n} series → public/series/`);
