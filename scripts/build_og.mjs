// One share card per ticker, so a link pasted into a chat unfurls with the
// instrument's name rather than the site's generic banner.
//
// The card carries no daily figure on purpose. The site is rebuilt every
// night and published from a git repository: 2,640 cards that change with
// the close would add tens of megabytes to its history every day. Name,
// class, exchange and sector change only when the book does, so the bytes
// are the same build after build and git sees nothing to commit.
//
// Runs after astro build (postbuild) and writes into dist/og/, which keeps
// the images out of this repository. ~1 min for the whole book with sharp.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import sharp from 'sharp';

const universe = JSON.parse(await readFile('src/data/universe.json', 'utf8'));
const CLASS = { 'us-stock': 'US Stock', 'ca-stock': 'Canada', 'eu-stock': 'Europe', 'asia-stock': 'Asia', etf: 'ETF', moex: 'MOEX', crypto: 'Crypto', fx: 'FX', commodity: 'Commodity', index: 'World Index' };
const slug = (s) => s.replace(/\./g, '_');
const esc = (s) => String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const fit = (s, max) => (s.length > max ? s.slice(0, max - 1) + '…' : s);

function card(u) {
  const meta = [CLASS[u.class] || u.class, u.exch, u.sector].filter(Boolean).join('  ·  ');
  const symSize = u.symbol.length > 8 ? 96 : u.symbol.length > 5 ? 120 : 150;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#0d0f11"/>
  <rect x="0" y="0" width="1200" height="6" fill="#2dd4bf"/>
  <rect x="64" y="56" width="48" height="48" rx="12" fill="#2dd4bf"/>
  <text x="88" y="90" text-anchor="middle" font-family="Inter, Helvetica, Arial, sans-serif" font-size="28" font-weight="900" fill="#04211d">α</text>
  <text x="128" y="90" font-family="Inter, Helvetica, Arial, sans-serif" font-size="30" font-weight="800" fill="#e7ecf0">Alfa<tspan fill="#2dd4bf">Cat</tspan></text>
  <text x="64" y="300" font-family="JetBrains Mono, Menlo, Consolas, monospace" font-size="${symSize}" font-weight="700" fill="#e7ecf0">${esc(u.symbol)}</text>
  <text x="64" y="372" font-family="Inter, Helvetica, Arial, sans-serif" font-size="44" font-weight="600" fill="#93a0ab">${esc(fit(u.name, 40))}</text>
  <text x="64" y="430" font-family="Inter, Helvetica, Arial, sans-serif" font-size="26" fill="#6b7a86">${esc(fit(meta, 70))}</text>
  <line x1="64" y1="530" x2="1136" y2="530" stroke="#272c32" stroke-width="2"/>
  <text x="64" y="578" font-family="Inter, Helvetica, Arial, sans-serif" font-size="24" fill="#93a0ab">Chart, key metrics and a year of daily closes  ·  azenha.ai/alfacat</text>
  <text x="1136" y="578" text-anchor="end" font-family="Inter, Helvetica, Arial, sans-serif" font-size="22" fill="#6b7a86">Information, not investment advice</text>
</svg>`;
}

await mkdir('dist/og', { recursive: true });
let n = 0;
const t0 = Date.now();
for (const u of universe) {
  const png = await sharp(Buffer.from(card(u))).png({ palette: true, colours: 48 }).toBuffer();
  await writeFile(`dist/og/${slug(u.symbol)}.png`, png);
  n++;
}
console.log(`og: ${n} cards in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
