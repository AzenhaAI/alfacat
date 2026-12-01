// A ticker is not a URL. Yahoo's ids carry the market as a dotted suffix
// (SHEL.L, 7203.T, 0001.HK), and a dot inside a path segment is a reliable way
// to find edge cases: static hosts and CDNs treat a trailing ".L" as a file
// extension and look for a file where a directory lives, service workers and
// some routers disagree about it, and it survives none of that predictably.
//
// So the ticker stays dotted everywhere it is *data* — the row's symbol, the
// CSV, the chart legend — and becomes underscored everywhere it is an *address*.
// Underscore never occurs in a real ticker, so the mapping is unambiguous, and
// every symbol shipped before this (AAPL, BRK-B, XAUUSD) is unchanged by it,
// which is what keeps already-released app builds working.
export const tickerSlug = (symbol: string): string => symbol.replace(/\./g, '_');
export const slugToTicker = (slug: string): string => slug.replace(/_/g, '.');
