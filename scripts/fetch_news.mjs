// Fetch recent headlines per instrument from Yahoo Finance per-ticker RSS
// (keyless, parsed server-side so no CORS issue). Writes src/data/news.json =
// { SYMBOL: [{ t: title, l: link, d: pubDate, s: source }], _fetchedAt }.
// Only headline + link + source are stored (no article body) — attribution only.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { yahooId } from './yahoo.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA = join(__dirname, '..', 'src', 'data');
const universe = JSON.parse(readFileSync(join(DATA, 'universe.json'), 'utf8'));
// MOEX has no Yahoo news feed → skip (handled by the `row.class === 'moex'` check below).
// Identify the tool honestly. Claiming to be Chrome is what gets throttled:
// measured today against Yahoo's chart API, a browser User-Agent from a
// non-browser client draws a 429 by the third request at 2.5s spacing, while
// this string sustains ~1 req/s indefinitely. Same reason the SEC and
// Wikipedia fetchers already introduce themselves properly.
const UA = { 'User-Agent': 'AlfaCat/1.0 (personal markets workbench; contact agent@azenha.ai)' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const decode = (s) => s
  .replace(/<!\[CDATA\[|\]\]>/g, '')
  .replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .trim();
const tag = (block, t) => { const m = block.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)); return m ? decode(m[1]) : ''; };

async function fetchNews(ysym) {
  const url = `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(ysym)}&region=US&lang=en-US`;
  const xml = await (await fetch(url, { headers: UA })).text();
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
  return items.map((b) => {
    const t = tag(b, 'title'), l = tag(b, 'link'), d = tag(b, 'pubDate'), desc = tag(b, 'description');
    // Yahoo descriptions often start with "Publisher -- ..."; use that as source.
    const src = (desc.match(/^([^-–]{2,32}?)\s+[-–]{2}/) || [])[1] || 'Yahoo Finance';
    return { t, l, d, s: src.trim(), x: `${t} ${desc}` };
  }).filter((i) => i.t && i.l);
}

// Yahoo's feed for a listing outside the US often carries US market news that
// has nothing to do with it: SK Hynix under a Dow futures headline, China
// Mobile under "Why are E.W. Scripps shares soaring". A headline is kept there
// only when it names the company or its ticker. US feeds are left as they are:
// theirs are on topic, and a sector story need not repeat the name.
const GENERIC = new Set(('group holding holdings corp corporation company limited inc plc international industries ' +
  'industrial technologies technology financial energy bank banco banca the and global systems services resources ' +
  'motor motors electric electronics trust fund shares class ltd new first national china chinese japan korea ' +
  'hong kong india american europe european asia pacific').split(' '));
function mentionsOf(row) {
  const words = String(row.name || '').toLowerCase().replace(/[^a-z0-9& ]/g, ' ').split(/\s+/)
    .filter((w) => w.length >= 3 && !GENERIC.has(w));
  const root = row.symbol.split('.')[0];
  if (/^[A-Za-z]{2,}$/.test(root)) words.push(root.toLowerCase());
  return [...new Set(words)];
}
const onTopic = (row, item) => {
  const hay = ` ${item.x.toLowerCase().replace(/[^a-z0-9& ]/g, ' ')} `;
  return mentionsOf(row).some((w) => hay.includes(` ${w} `));
};

const news = {};
let ok = 0, empty = 0;
for (const row of universe) {
  if (row.class === 'moex') continue;
  const ysym = yahooId(row);
  try {
    const items = (await fetchNews(ysym))
      .filter((i) => row.region === 'us' || onTopic(row, i))
      .slice(0, 6)
      .map(({ x, ...i }) => i);
    if (items.length) { news[row.symbol] = items; ok++; console.log(`ok   ${row.symbol.padEnd(7)} ${items.length} headlines`); }
    else { empty++; console.log(`--   ${row.symbol.padEnd(7)} no headlines`); }
    await sleep(250);
  } catch (e) {
    empty++;
    console.warn(`FAIL ${row.symbol}: ${e.message}`);
  }
}
news._fetchedAt = new Date().toISOString();
writeFileSync(join(DATA, 'news.json'), JSON.stringify(news));
console.log(`done — ${ok} with news, ${empty} without. news.json written`);
