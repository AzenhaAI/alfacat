// The rows behind the Markets heatmap: the largest USD listings by market
// cap, with what a tile needs and nothing else. Fetched only when the heatmap
// is opened; universe.json carries 1.4 MB of figures the tiles never show.
import universe from '../data/universe.json';
import { tickerSlug } from '../lib/slug';

// The sources name sectors differently for the same thing; one label each.
const SECTOR: Record<string, string> = {
  'Information Technology': 'Technology', 'Health Care': 'Healthcare', 'Communication Services': 'Communication',
  Telecommunications: 'Communication', Consumer: 'Consumer Discretionary',
};
export function GET() {
  const rows = (universe as any[])
    .filter((u) => !u.retired && u.ccy === 'USD' && typeof u.mcap === 'number' && u.mcap > 0 && typeof u.chg1d === 'number')
    .sort((a, b) => b.mcap - a.mcap)
    .slice(0, 240)
    .map((u) => [u.symbol, u.name, SECTOR[u.sector] || u.sector || 'Other', Math.round(u.mcap / 1e6), +u.chg1d.toFixed(2), tickerSlug(u.symbol)]);
  return new Response(JSON.stringify(rows), { headers: { 'content-type': 'application/json; charset=utf-8' } });
}
