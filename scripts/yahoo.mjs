// Derive a Yahoo Finance symbol from our internal symbol + asset class, so
// fetch_eod.mjs and fetch_news.mjs don't need a hand-maintained map per ticker.
// Only commodities need an override (futures use non-obvious codes).
const COMMODITY_YAHOO = {
  XAUUSD: 'GC=F', XAGUSD: 'SI=F', WTI: 'CL=F', BRENT: 'BZ=F', NATGAS: 'NG=F', COPPER: 'HG=F', WHEAT: 'ZW=F',
};

const INDEX_YAHOO = {
  FTSE100: '^FTSE', HSI: '^HSI', N225: '^N225', DAX: '^GDAXI',
  STOXX50: '^STOXX50E', SHCOMP: '000001.SS', EMRG: 'EEM',
};

export function yahooId(u) {
  if (u.class === 'index') return INDEX_YAHOO[u.symbol] || u.symbol;
  if (u.class === 'crypto') return `${u.symbol}-USD`;
  if (u.class === 'fx') return `${u.symbol}=X`;
  if (u.class === 'commodity') return COMMODITY_YAHOO[u.symbol] || u.symbol;
  return u.symbol; // us-stock, etf — ticker matches Yahoo directly
}
