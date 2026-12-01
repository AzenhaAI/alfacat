// One currency table for the whole site. There used to be seven copies of a
// five-entry map (format.ts, screener, markets, portfolio, ticker x2,
// watchlist.js); anything outside those five rendered as a bare number, so
// the Hang Seng showed "25,495" in the same sortable column as "$103.33".
//
// A currency we have no glyph for still gets its ISO code — an unlabelled
// number in a price column is a wrong number, not a missing one.
export const CCY_SYM: Record<string, string> = {
  USD: '$', EUR: '€', GBP: '£', JPY: '¥', RUB: '₽',
  CHF: 'CHF ', CAD: 'C$', AUD: 'A$', NZD: 'NZ$',
  CNY: '¥', HKD: 'HK$', TWD: 'NT$', KRW: '₩', SGD: 'S$', INR: '₹',
  SEK: 'kr ', DKK: 'kr ', NOK: 'kr ', PLN: 'zł ', CZK: 'Kč ',
  ILS: '₪', TRY: '₺', BRL: 'R$', MXN: 'Mex$', ZAR: 'R ',
};

/// Prefix for a price in [ccy]: a glyph when we have one, otherwise the code.
export function ccyPrefix(ccy: string | null | undefined): string {
  if (!ccy) return '';
  return CCY_SYM[ccy] ?? `${ccy} `;
}
