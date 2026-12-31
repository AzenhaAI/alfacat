// What the desktop overview draws that no other file carries in one place:
// the heatmap rows with every period's move, the day's movers and the next
// earnings dates. Built from the same closes as the rest of the site.
import fs from 'node:fs';
import path from 'node:path';
import universe from '../data/universe.json';
import meta from '../data/meta.json';
import earningsData from '../data/earnings.json';
import { tickerSlug } from '../lib/slug';

// The sources name sectors differently for the same thing; one label each.
const SECTOR: Record<string, string> = {
  'Information Technology': 'Technology', 'Health Care': 'Healthcare', 'Communication Services': 'Communication',
  Telecommunications: 'Communication', Consumer: 'Consumer Discretionary',
};
const PRICES = path.join(process.cwd(), 'src/data/prices');
function closes(symbol: string): number[] {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(PRICES, `${symbol}.json`), 'utf8'));
    return (j.ohlc ?? []).map((r: number[]) => r[4]).filter((v: number) => Number.isFinite(v) && v > 0);
  } catch {
    return [];
  }
}
// Move from the close `back` sessions ago to the last one; null when the
// history is too short to say, so a young listing shows a dash, not a guess.
const move = (c: number[], back: number): number | null =>
  c.length > back ? +((c[c.length - 1] / c[c.length - 1 - back] - 1) * 100).toFixed(2) : null;

export function GET() {
  const live = (universe as any[]).filter((u) => !u.retired);
  const heat = live
    .filter((u) => u.ccy === 'USD' && typeof u.mcap === 'number' && u.mcap > 0 && typeof u.chg1d === 'number')
    .sort((a, b) => b.mcap - a.mcap)
    .slice(0, 240)
    .map((u) => {
      const c = closes(u.symbol);
      return [
        u.symbol, u.name, SECTOR[u.sector] || u.sector || 'Other', Math.round(u.mcap / 1e6), tickerSlug(u.symbol), u.price,
        +u.chg1d.toFixed(2), move(c, 5), move(c, 21), typeof u.chgYTD === 'number' ? +u.chgYTD.toFixed(2) : null,
        // A year needs close to a year of sessions; 240 allows for holidays.
        c.length >= 240 ? +((c[c.length - 1] / c[0] - 1) * 100).toFixed(2) : null,
      ];
    });

  // The same book the Markets page ranks: MOEX listings stay off the default view.
  // A row whose last close is days behind the book's is not today's mover.
  const fresh = (u: any) => !u.asof || !(meta as any).latestBar || Date.parse((meta as any).latestBar) - Date.parse(u.asof) <= 3 * 864e5;
  const ranked = live.filter((u) => u.class !== 'moex' && typeof u.chg1d === 'number' && fresh(u)).sort((a, b) => b.chg1d - a.chg1d);
  const mv = (u: any) => [u.symbol, u.name, u.price, u.ccy, +u.chg1d.toFixed(2), tickerSlug(u.symbol)];
  // A single bad bar from a source shows as a jump one day and the same
  // jump back the next, to within a couple of percent. Neither day is a
  // market move, so neither leads the list. A real fall and rebound rarely
  // lands that close to where it began, and stays.
  const spike = (u: any): boolean => {
    const c = closes(u.symbol), n = c.length;
    if (n < 3) return false;
    const today = c[n - 1] / c[n - 2] - 1, before = c[n - 2] / c[n - 3] - 1;
    return Math.abs(today) > 0.1 && Math.abs(before) > 0.1 && today * before < 0 && Math.abs(c[n - 1] / c[n - 3] - 1) < 0.025;
  };
  const top = (rows: any[]) => rows.filter((u) => !spike(u)).slice(0, 5).map(mv);
  const movers = { up: top(ranked.slice(0, 15)), down: top(ranked.slice(-15).reverse()) };

  const nameOf: Record<string, string> = Object.fromEntries((universe as any[]).map((u) => [u.symbol, u.name]));
  const today = new Date().toISOString().slice(0, 10);
  const earnings = Object.entries(earningsData as Record<string, any>)
    .filter(([k, v]) => k !== '_fetchedAt' && v?.date && v.date >= today && nameOf[k])
    .map(([symbol, v]) => [symbol, nameOf[symbol], v.date as string, tickerSlug(symbol)])
    .sort((a, b) => a[2].localeCompare(b[2]))
    ;
  // Every date on file, so the page can put the reader's own companies first.
  const earn = Object.fromEntries(earnings.map((e) => [e[0], e[2]]));

  return new Response(JSON.stringify({ asof: (meta as any).latestBar ?? '', heat, movers, earnings: earnings.slice(0, 24), earn, earnAsof: String((earningsData as any)._fetchedAt ?? '').slice(0, 10) }), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
