// The index behind the header search: one compact row per instrument, fetched
// once when the search is first opened. universe.json is 1.4 MB and carries
// every figure; a search needs the symbol, the name, the class and the slug,
// which is ~110 KB for 2,640 instruments and a third of that over the wire.
import universe from '../data/universe.json';
import { tickerSlug } from '../lib/slug';

export function GET() {
  const rows = (universe as any[]).map((u) => [u.symbol, u.name, u.class, tickerSlug(u.symbol)]);
  return new Response(JSON.stringify(rows), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
