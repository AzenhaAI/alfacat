// Which economy an instrument belongs to, for links to BullDozer, the sister
// statistics site (country profiles and the weekly economy table).
const SUFFIX: Record<string, string> = {
  T: 'JPN', KS: 'KOR', L: 'GBR', HK: 'HKG', TO: 'CAN', AX: 'AUS', NS: 'IND', DE: 'DEU', MI: 'ITA',
  PA: 'FRA', AS: 'NLD', BR: 'BEL', MC: 'ESP', SI: 'SGP', ST: 'SWE', SW: 'CHE',
};
const INDEX: Record<string, string> = {
  N225: 'JPN', FTSE100: 'GBR', HSI: 'HKG', DAX: 'DEU', STOXX50: 'EA', SHCOMP: 'CHN',
  SPY: 'USA', VOO: 'USA', IVV: 'USA', DIA: 'USA', QQQ: 'USA', IWM: 'USA', VTI: 'USA',
};
const CCY: Record<string, string> = {
  EUR: 'EA', JPY: 'JPN', GBP: 'GBR', AUD: 'AUS', CAD: 'CAN', CHF: 'CHE', CNY: 'CHN', HKD: 'HKG',
  INR: 'IND', SEK: 'SWE', RUB: 'RUS',
};
// BullDozer's profile slugs (its countrySlug of the common name); the euro area has none.
const SLUG: Record<string, string> = {
  USA: 'united-states', JPN: 'japan', KOR: 'south-korea', GBR: 'united-kingdom', HKG: 'hong-kong', CAN: 'canada',
  AUS: 'australia', IND: 'india', DEU: 'germany', ITA: 'italy', FRA: 'france', NLD: 'netherlands', BEL: 'belgium',
  ESP: 'spain', SGP: 'singapore', SWE: 'sweden', CHE: 'switzerland', CHN: 'china', RUS: 'russia',
};

export function countryOf(symbol: string, cls: string): string | null {
  if (cls === 'moex') return 'RUS';
  if (cls === 'us-stock') return 'USA';
  if (cls === 'fx') {
    const a = symbol.slice(0, 3), b = symbol.slice(3, 6);
    return CCY[a === 'USD' ? b : a] ?? null;
  }
  if (INDEX[symbol]) return INDEX[symbol];
  const i = symbol.lastIndexOf('.');
  return i > 0 ? SUFFIX[symbol.slice(i + 1)] ?? null : null;
}

export const bulldozerProfile = (iso: string): string | null => (SLUG[iso] ? `/bulldozer/country/${SLUG[iso]}/` : null);
