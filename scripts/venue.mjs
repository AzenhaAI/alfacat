// Venue names as they should appear on a filter chip.
//
// Yahoo reports the venue per instrument, which is authoritative for equities
// and useless for everything else: crypto comes back as "CCC" and currency
// pairs as "CCY". It also spells one venue several ways depending on the row
// ("ARCA" / "NYSEArca", "Swiss" / "Zurich"), which splits a single market into
// two chips that each hide the other's rows.
const EXCH_ALIAS = { NYSEArca: 'ARCA', Zurich: 'Swiss', HKSE: 'HKEX', CCC: 'Crypto', CCY: 'FX' };
// Classes that do not trade on a venue keep the label we chose for them.
const OWN_VENUE = new Set(['crypto', 'fx', 'commodity']);
export const venueName = (cls, reported, current) =>
  OWN_VENUE.has(cls) ? (current ?? null) : (EXCH_ALIAS[reported] ?? reported ?? current ?? null);
