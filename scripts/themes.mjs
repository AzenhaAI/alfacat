// Thematic baskets — cross-cutting groupings that don't fit the asset-class
// field (a theme spans US stocks of several sectors). Used twice:
//   * universe.json rows get a `themes: ['ai']` tag → the Screener can filter
//     by theme alongside Crypto / ETF / FX / MOEX
//   * indices.json builds an equal-weight line from the same list
// One source, so the chart and the filtered list can never disagree.

/// The AI build-out: chips & foundry, the hyperscalers training the models,
/// AI-native platforms, and the hardware data centres actually run on.
export const AI_SYMBOLS = [
  // chips & foundry
  'NVDA', 'AMD', 'TSM', 'ASML', 'AVGO', 'MU', 'ARM', 'MRVL', 'INTC',
  // hyperscalers / model builders
  'MSFT', 'GOOGL', 'AMZN', 'META', 'ORCL',
  // AI-native platforms and data-centre hardware
  'PLTR', 'NBIS', 'SMCI', 'VRT', 'ANET',
];

/// The same basket in its three layers, in the order the build-out runs:
/// silicon, the clouds that buy it, and what the clouds run on and sell.
/// Exported with the AlfaCat AI line, so the app's AI screen and anything
/// on the site group the 19 names the same way. Every symbol appears once
/// and the union is AI_SYMBOLS (checked below).
export const AI_LAYERS = [
  { key: 'chips', name: 'Chips & foundry', symbols: ['NVDA', 'AMD', 'TSM', 'ASML', 'AVGO', 'MU', 'ARM', 'MRVL', 'INTC'] },
  { key: 'clouds', name: 'Hyperscalers', symbols: ['MSFT', 'GOOGL', 'AMZN', 'META', 'ORCL'] },
  { key: 'platforms', name: 'Platforms & hardware', symbols: ['PLTR', 'NBIS', 'SMCI', 'VRT', 'ANET'] },
];
{
  const flat = AI_LAYERS.flatMap((l) => l.symbols);
  if (flat.length !== AI_SYMBOLS.length || !AI_SYMBOLS.every((s) => flat.includes(s))) {
    throw new Error('AI_LAYERS must cover AI_SYMBOLS exactly once');
  }
}
/// More baskets, built the same way: equal-weight, our own selection from
/// what the book carries, grouped in layers. Each gets a Screener chip and an
/// index line of its own (indices.json `themes`, kept out of the News chart's
/// `lines` so its chips stay few). Listed only where the book holds enough of
/// the field to be honest about it — cybersecurity and GLP-1 waited until the
/// names they lacked (Zscaler, Cloudflare, Check Point; Novo Nordisk) were in
/// (scripts/build_universe.mjs EXTRA_STOCKS, 2 Nov 2026).
const SEMI_LAYERS = [
  { key: 'design', name: 'Chip design & IP', symbols: ['NVDA', 'AVGO', 'AMD', 'QCOM', 'MRVL', 'ARM', 'MPWR', 'LSCC'] },
  { key: 'analog', name: 'Analog & power', symbols: ['TXN', 'ADI', 'NXPI', 'MCHP', 'ON', 'SWKS', 'QRVO', 'IFX.DE'] },
  { key: 'fabs', name: 'Foundry & memory', symbols: ['TSM', 'MU', 'INTC', '005930.KS', '000660.KS'] },
  { key: 'tools', name: 'Equipment', symbols: ['ASML', 'AMAT', 'LRCX', 'KLAC', 'TER', 'ENTG', 'ASM.AS', '8035.T'] },
];
const DEFENCE_LAYERS = [
  { key: 'primes', name: 'US primes', symbols: ['LMT', 'NOC', 'GD', 'RTX', 'LHX', 'HII', 'BWXT'] },
  { key: 'services', name: 'Defence tech', symbols: ['LDOS', 'CACI', 'SAIC', 'BAH', 'KTOS', 'AVAV', 'MRCY', 'KRMN'] },
  { key: 'aero', name: 'Aerospace', symbols: ['BA', 'HWM', 'TDG', 'TXT', 'AIR.PA', 'SAF.PA'] },
  { key: 'europe', name: 'Europe', symbols: ['RHM.DE', 'BA.L', 'HO.PA', 'LDO.MI', 'SAAB-B.ST'] },
];
const POWER_LAYERS = [
  { key: 'generation', name: 'Generation & nuclear', symbols: ['CEG', 'VST', 'TLN', 'NRG', 'NEE', 'SO', 'D', 'DUK', 'LEU'] },
  { key: 'grid', name: 'Grid & equipment', symbols: ['GEV', 'ETN', 'PWR', 'EME', 'CAT'] },
  { key: 'solar', name: 'Solar', symbols: ['FSLR', 'ENPH'] },
];
const CYBER_LAYERS = [
  { key: 'platforms', name: 'Security platforms', symbols: ['PANW', 'CRWD', 'FTNT', 'CHKP'] },
  { key: 'cloud', name: 'Cloud & identity', symbols: ['ZS', 'NET', 'OKTA', 'S'] },
];
const GLP1_LAYERS = [
  { key: 'makers', name: 'On the market', symbols: ['LLY', 'NVO'] },
  { key: 'pipeline', name: 'In trials', symbols: ['AMGN', 'VKTX'] },
  { key: 'sellers', name: 'Telehealth', symbols: ['HIMS'] },
];
const CRYPTO_LAYERS = [
  { key: 'venues', name: 'Exchanges & brokers', symbols: ['COIN', 'HOOD'] },
  { key: 'holders', name: 'Treasuries & miners', symbols: ['MSTR', 'MARA', 'CLSK'] },
  { key: 'payments', name: 'Payments', symbols: ['XYZ', 'PYPL'] },
];

/// theme key → { label, name, index, symbols, layers }. `label` is the
/// Screener chip, `name` the index line, `index` its key in indices.json.
/// Add a basket here and it shows up in the Screener, the data and the app.
export const THEMES = {
  ai: { label: 'AI', name: 'AlfaCat AI', index: 'AIDX', symbols: AI_SYMBOLS, layers: AI_LAYERS },
  semis: { label: 'Semis', name: 'AlfaCat Semiconductors', index: 'SEMI', layers: SEMI_LAYERS },
  defence: { label: 'Defence', name: 'AlfaCat Defence', index: 'DEFN', layers: DEFENCE_LAYERS },
  power: { label: 'Power for AI', name: 'AlfaCat Power for AI', index: 'APWR', layers: POWER_LAYERS },
  'crypto-stocks': { label: 'Crypto stocks', name: 'AlfaCat Crypto Stocks', index: 'CRYS', layers: CRYPTO_LAYERS },
  cyber: { label: 'Cybersecurity', name: 'AlfaCat Cybersecurity', index: 'CYSC', layers: CYBER_LAYERS },
  glp1: { label: 'GLP-1', name: 'AlfaCat GLP-1', index: 'GLP1', layers: GLP1_LAYERS },
};
for (const [k, t] of Object.entries(THEMES)) {
  const flat = t.layers.flatMap((l) => l.symbols);
  if (new Set(flat).size !== flat.length) throw new Error(`theme ${k}: a symbol sits in two layers`);
  t.symbols ??= flat;
  if (t.symbols.length !== flat.length || !t.symbols.every((s) => flat.includes(s))) {
    throw new Error(`theme ${k}: layers must cover its symbols exactly once`);
  }
}
