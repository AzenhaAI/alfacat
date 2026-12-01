// Shared formatting + tiny SVG helpers used across AlfaCat pages.
import { ccyPrefix } from './ccy';
export { CCY_SYM, ccyPrefix } from './ccy';

export const CLASS_LABEL: Record<string, string> = {
  'us-stock': 'US Stock',
  'ca-stock': 'Canada',
  'eu-stock': 'Europe',
  'asia-stock': 'Asia',
  etf: 'ETF',
  moex: 'MOEX',
  crypto: 'Crypto',
  fx: 'FX',
  commodity: 'Commodity',
  index: 'World Index',
};

export function fmtPrice(v: number | null | undefined, ccy = 'USD'): string {
  // A row with no price must render as a dash. It used to throw here, and
  // because fmtPrice runs at build time the whole nightly deploy died with it.
  if (v == null || !Number.isFinite(v)) return '—';
  const dp = v < 5 ? 4 : v < 1000 ? 2 : 0;
  const s = v.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  return `${ccyPrefix(ccy)}${s}`;
}

export function fmtPct(v: number | null): string {
  if (v == null) return '—';
  return `${v > 0 ? '+' : ''}${v.toFixed(2)}%`;
}

export function fmtCap(v: number | null): string {
  if (v == null) return '—';
  if (v >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(0)}M`;
  return `$${v}`;
}

/** Compact number for share volume / turnover: 55_991_275 -> 56.0M, 7.1e9 -> 7.13B. */
export function fmtCompact(v: number | null): string {
  if (v == null) return '—';
  const a = Math.abs(v);
  if (a >= 1e12) return (v / 1e12).toFixed(2) + 'T';
  if (a >= 1e9) return (v / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return (v / 1e6).toFixed(1) + 'M';
  if (a >= 1e3) return (v / 1e3).toFixed(0) + 'K';
  return String(Math.round(v));
}

export function dir(v: number | null): 'up' | 'down' | 'flat' {
  if (v == null || Math.abs(v) < 0.005) return 'flat';
  return v > 0 ? 'up' : 'down';
}

/** Inline sparkline path from a series of closes, fitted to width x height. */
export function sparkPath(values: number[], w = 120, h = 34, pad = 2): string {
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const step = (w - pad * 2) / (values.length - 1);
  return values
    .map((v, i) => {
      const x = pad + i * step;
      const y = h - pad - ((v - min) / span) * (h - pad * 2);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}
