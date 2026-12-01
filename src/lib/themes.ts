// The theme baskets as the site shows them — the same figures the app's
// theme screens compute (alfacat_app lib/theme_basket.dart), built once at
// build time from the published data. Descriptive only: where a basket
// stands and what moved it, never what to buy.
import indices from '../../public/data/indices.json';
import universe from '../../public/data/universe.json';

export const THEME_ORDER = ['ai', 'semis', 'defence', 'power', 'cyber', 'glp1', 'crypto-stocks'] as const;
export type ThemeKey = (typeof THEME_ORDER)[number];

export const THEME_TITLE: Record<ThemeKey, string> = {
  ai: 'AI build-out',
  semis: 'Semiconductors',
  defence: 'Defence',
  power: 'Power for AI',
  cyber: 'Cybersecurity',
  glp1: 'GLP-1',
  'crypto-stocks': 'Crypto stocks',
};

export const THEME_INTRO: Record<ThemeKey, (n: number) => string> = {
  ai: (n) => `The AlfaCat AI index: ${n} names along the AI build-out, equally weighted — the chips, the clouds that buy them, and the platforms and hardware they run on. A study view, not a list of picks.`,
  semis: (n) => `AlfaCat Semiconductors: ${n} chip makers in the US, Europe, Japan and Korea, equally weighted — design, analog and power, foundry and memory, and the equipment fabs buy. A study view, not a list of picks.`,
  defence: (n) => `AlfaCat Defence: ${n} names, equally weighted — the US primes, defence tech, aerospace, and Europe's majors. A study view, not a list of picks.`,
  power: (n) => `AlfaCat Power for AI: ${n} names behind the electricity data centres draw, equally weighted — generation and nuclear, the grid and its equipment, and solar. A study view, not a list of picks.`,
  cyber: (n) => `AlfaCat Cybersecurity: ${n} security companies, equally weighted — the platforms that sell the firewall and the endpoint, and the cloud and identity names. A study view, not a list of picks.`,
  glp1: (n) => `AlfaCat GLP-1: ${n} names tied to the weight-loss and diabetes drugs, equally weighted — the makers with drugs on the market, the companies with one in trials, and a telehealth seller. A study view, not a list of picks.`,
  'crypto-stocks': (n) => `AlfaCat Crypto Stocks: ${n} listed companies tied to crypto, equally weighted — exchanges and brokers, bitcoin treasuries and miners, and payments. Shares, not coins. A study view, not a list of picks.`,
};

type Line = { key: string; name: string; chg: number | null; values: (number | null)[]; members?: string[]; layers?: { key: string; name: string; symbols: string[] }[]; theme?: string };
type Row = { symbol: string; name: string; class: string; ccy?: string; price?: number | null; chg1d?: number | null; chgYTD?: number | null; pe?: number | null; rsi?: number | null; ma50dist?: number | null; fromHi?: number | null; nextEarnings?: string; indices?: string[]; themes?: string[] };

const idx = indices as unknown as { dates: string[]; lines: Line[]; themes?: Line[] };
const book = universe as unknown as Row[];
const bySym = new Map(book.map((r) => [r.symbol, r]));

const mean = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => x != null && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const v = [...xs].sort((a, b) => a - b), m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
export const windowChg = (values?: (number | null)[]) => {
  const v = (values ?? []).filter((x): x is number => x != null);
  return v.length >= 2 && v[0] ? (v[v.length - 1] / v[0] - 1) * 100 : null;
};
const lineByKey = (k: string) => [...idx.lines, ...(idx.themes ?? [])].find((l) => l.key === k);

export function basket(theme: ThemeKey) {
  const line = [...idx.lines, ...(idx.themes ?? [])].find((l) => l.theme === theme || (theme === 'ai' && l.key === 'AIDX'));
  if (!line?.members?.length) return null;
  const members = line.members.map((s) => bySym.get(s)).filter((r): r is Row => !!r);
  if (!members.length) return null;
  const inBook = new Set(members.map((m) => m.symbol));
  const layers = (line.layers?.length ? line.layers : [{ key: 'all', name: 'The basket', symbols: members.map((m) => m.symbol) }])
    .map((l) => ({ ...l, rows: l.symbols.filter((s) => inBook.has(s)).map((s) => bySym.get(s)!) }))
    .filter((l) => l.rows.length)
    .map((l) => ({ ...l, day: mean(l.rows.map((r) => r.chg1d)), ytd: mean(l.rows.map((r) => r.chgYTD)) }));
  const withChg = members.filter((m) => m.chg1d != null);
  const shares = withChg.map((m) => ({ row: m, share: (m.chg1d as number) / withChg.length })).sort((a, b) => b.share - a.share);
  const pos = (r: Row) => r.pe != null && r.pe > 0;
  const spPe = book.filter((r) => r.indices?.includes('sp500') && pos(r)).map((r) => r.pe as number);
  const today = new Date().toISOString().slice(0, 10);
  const until = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10);
  return {
    theme, title: THEME_TITLE[theme], intro: THEME_INTRO[theme](members.length),
    line, dates: idx.dates, sp500: lineByKey('VOO'), nasdaq: lineByKey('QQQ'),
    members, count: members.length, layers, shares,
    dayChg: line.chg ?? mean(members.map((m) => m.chg1d)),
    yearChg: windowChg(line.values), spYearChg: windowChg(lineByKey('VOO')?.values),
    aboveMa50: members.filter((m) => m.ma50dist != null && m.ma50dist > 0).length,
    withMa50: members.filter((m) => m.ma50dist != null).length,
    nearHigh: members.filter((m) => m.fromHi != null && m.fromHi >= -5).length,
    rsiHot: members.filter((m) => m.rsi != null && m.rsi >= 70).length,
    rsiCold: members.filter((m) => m.rsi != null && m.rsi <= 30).length,
    medianPe: median(members.filter(pos).map((m) => m.pe as number)), withPe: members.filter(pos).length,
    sp500MedianPe: median(spPe),
    // Reports from the build date on; the nightly rebuild keeps "today" honest.
    upcoming: members.filter((m) => m.nextEarnings && m.nextEarnings >= today && m.nextEarnings <= until)
      .sort((a, b) => (a.nextEarnings ?? '').localeCompare(b.nextEarnings ?? '')),
    today,
  };
}

/// One line per basket for the Markets block.
export const themeSummaries = () => THEME_ORDER.map((t) => basket(t)).filter((b): b is NonNullable<ReturnType<typeof basket>> => !!b);
