// Deterministic seed generator for AlfaCat.
// Produces src/data/universe.json (instruments + latest metrics) and
// src/data/prices/<SYMBOL>.json (1y daily OHLCV). All values are SAMPLE data
// (sample:true) so the site renders offline; fetch_eod.mjs overwrites with real EOD.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { enrich } from './metrics.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA = join(__dirname, '..', 'src', 'data');
const PRICES = join(DATA, 'prices');
mkdirSync(PRICES, { recursive: true });

// Small deterministic PRNG (mulberry32) so seeds are stable across runs.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

// Universe: real symbols, plausible fundamentals. class = asset class.
// `stooq`/`moex`/`coingecko` id = how fetch_eod.mjs will pull real EOD later.
const UNIVERSE = [
  // --- US equities ---
  { symbol: 'AAPL',  name: 'Apple',            class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Technology',   px: 212, mcap: 3250e9, pe: 32, div: 0.5, stooq: 'aapl.us' },
  { symbol: 'MSFT',  name: 'Microsoft',        class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Technology',   px: 448, mcap: 3330e9, pe: 36, div: 0.7, stooq: 'msft.us' },
  { symbol: 'NVDA',  name: 'NVIDIA',           class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Technology',   px: 128, mcap: 3150e9, pe: 55, div: 0.03, stooq: 'nvda.us' },
  { symbol: 'AMZN',  name: 'Amazon',           class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Consumer',     px: 201, mcap: 2100e9, pe: 44, div: 0, stooq: 'amzn.us' },
  { symbol: 'JPM',   name: 'JPMorgan Chase',   class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Financials',   px: 205, mcap: 590e9,  pe: 12, div: 2.2, stooq: 'jpm.us' },
  { symbol: 'XOM',   name: 'Exxon Mobil',      class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Energy',       px: 114, mcap: 505e9,  pe: 14, div: 3.3, stooq: 'xom.us' },
  { symbol: 'KO',    name: 'Coca-Cola',        class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Consumer',     px: 63,  mcap: 272e9,  pe: 26, div: 3.1, stooq: 'ko.us' },
  { symbol: 'PFE',   name: 'Pfizer',           class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Healthcare',   px: 28,  mcap: 159e9,  pe: 11, div: 5.9, stooq: 'pfe.us' },
  { symbol: 'NBIS',  name: 'Nebius Group',     class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Technology',   px: 38,  mcap: 9e9,    pe: null, div: 0 },
  // AI complex — chips, foundry, gear and platforms behind the build-out.
  // These make up the AlfaCat AI index (see scripts/indices.mjs).
  { symbol: 'TSM',   name: 'TSMC',             class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Technology',   px: 210, mcap: 1090e9, pe: 33, div: 1.2 },
  { symbol: 'ASML',  name: 'ASML',             class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Technology',   px: 780, mcap: 307e9,  pe: 38, div: 0.9 },
  { symbol: 'AVGO',  name: 'Broadcom',         class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Technology',   px: 240, mcap: 1120e9, pe: 45, div: 1.0 },
  { symbol: 'MU',    name: 'Micron Technology',class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Technology',   px: 105, mcap: 117e9,  pe: 20, div: 0.4 },
  { symbol: 'PLTR',  name: 'Palantir',         class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Technology',   px: 78,  mcap: 176e9,  pe: 200,div: 0 },
  { symbol: 'ARM',   name: 'Arm Holdings',     class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Technology',   px: 150, mcap: 158e9,  pe: 90, div: 0 },
  { symbol: 'SMCI',  name: 'Super Micro',      class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Technology',   px: 35,  mcap: 21e9,   pe: 15, div: 0 },
  { symbol: 'VRT',   name: 'Vertiv',           class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Industrials',  px: 120, mcap: 45e9,   pe: 40, div: 0.1 },
  { symbol: 'MRVL',  name: 'Marvell',          class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Technology',   px: 95,  mcap: 82e9,   pe: 55, div: 0.3 },
  { symbol: 'ANET',  name: 'Arista Networks',  class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Technology',   px: 105, mcap: 131e9,  pe: 42, div: 0 },
  { symbol: 'GOOGL', name: 'Alphabet',         class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Technology',   px: 178, mcap: 2200e9, pe: 24, div: 0.4 },
  { symbol: 'META',  name: 'Meta Platforms',   class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Technology',   px: 640, mcap: 1620e9, pe: 27, div: 0.3 },
  { symbol: 'TSLA',  name: 'Tesla',            class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Consumer',     px: 260, mcap: 830e9,  pe: 70, div: 0 },
  { symbol: 'BRK-B', name: 'Berkshire Hathaway',class:'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Financials',   px: 470, mcap: 1020e9, pe: 22, div: 0 },
  { symbol: 'V',     name: 'Visa',             class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Financials',   px: 330, mcap: 640e9,  pe: 30, div: 0.7 },
  { symbol: 'MA',    name: 'Mastercard',       class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Financials',   px: 520, mcap: 480e9,  pe: 34, div: 0.5 },
  { symbol: 'UNH',   name: 'UnitedHealth',     class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Healthcare',   px: 560, mcap: 510e9,  pe: 19, div: 1.6 },
  { symbol: 'HD',    name: 'Home Depot',       class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Consumer',     px: 390, mcap: 390e9,  pe: 25, div: 2.3 },
  { symbol: 'DIS',   name: 'Walt Disney',      class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Communication',px: 112, mcap: 205e9,  pe: 20, div: 1.0 },
  { symbol: 'NFLX',  name: 'Netflix',          class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Communication',px: 980, mcap: 420e9,  pe: 44, div: 0 },
  { symbol: 'ADBE',  name: 'Adobe',            class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Technology',   px: 510, mcap: 230e9,  pe: 28, div: 0 },
  { symbol: 'CRM',   name: 'Salesforce',       class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Technology',   px: 300, mcap: 290e9,  pe: 40, div: 0.5 },
  { symbol: 'ORCL',  name: 'Oracle',           class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Technology',   px: 175, mcap: 480e9,  pe: 35, div: 0.9 },
  { symbol: 'INTC',  name: 'Intel',            class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Technology',   px: 32,  mcap: 140e9,  pe: null, div: 0 },
  { symbol: 'AMD',   name: 'Advanced Micro Devices', class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Technology', px: 155, mcap: 250e9, pe: 110, div: 0 },
  { symbol: 'CSCO',  name: 'Cisco Systems',    class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Technology',   px: 58,  mcap: 230e9,  pe: 19, div: 2.8 },
  { symbol: 'IBM',   name: 'IBM',              class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Technology',   px: 195, mcap: 180e9,  pe: 24, div: 3.5 },
  { symbol: 'WMT',   name: 'Walmart',          class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Consumer',     px: 72,  mcap: 580e9,  pe: 35, div: 1.0 },
  { symbol: 'PG',    name: 'Procter & Gamble', class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Consumer',     px: 168, mcap: 395e9,  pe: 25, div: 2.3 },
  { symbol: 'MCD',   name: "McDonald's",       class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Consumer',     px: 295, mcap: 210e9,  pe: 24, div: 2.3 },
  { symbol: 'NKE',   name: 'Nike',             class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Consumer',     px: 78,  mcap: 118e9,  pe: 24, div: 2.1 },
  { symbol: 'SBUX',  name: 'Starbucks',        class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Consumer',     px: 92,  mcap: 104e9,  pe: 30, div: 2.6 },
  { symbol: 'COST',  name: 'Costco',           class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Consumer',     px: 890, mcap: 395e9,  pe: 50, div: 0.5 },
  { symbol: 'PEP',   name: 'PepsiCo',          class: 'us-stock', exch: 'NASDAQ', ccy: 'USD', sector: 'Consumer',     px: 168, mcap: 230e9,  pe: 22, div: 3.2 },
  { symbol: 'T',     name: 'AT&T',             class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Communication',px: 22,  mcap: 160e9,  pe: 14, div: 5.6 },
  { symbol: 'VZ',    name: 'Verizon',          class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Communication',px: 42,  mcap: 178e9,  pe: 10, div: 6.5 },
  { symbol: 'BA',    name: 'Boeing',           class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Industrials',  px: 185, mcap: 110e9,  pe: null, div: 0 },
  { symbol: 'CAT',   name: 'Caterpillar',      class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Industrials',  px: 380, mcap: 190e9,  pe: 18, div: 1.5 },
  { symbol: 'GE',    name: 'General Electric', class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Industrials',  px: 195, mcap: 215e9,  pe: 35, div: 0.7 },
  { symbol: 'MMM',   name: '3M',               class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Industrials',  px: 135, mcap: 74e9,   pe: 19, div: 2.0 },
  { symbol: 'GS',    name: 'Goldman Sachs',    class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Financials',   px: 590, mcap: 195e9,  pe: 14, div: 2.2 },
  { symbol: 'BAC',   name: 'Bank of America',  class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Financials',   px: 44,  mcap: 340e9,  pe: 13, div: 2.4 },
  { symbol: 'WFC',   name: 'Wells Fargo',      class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Financials',   px: 76,  mcap: 250e9,  pe: 13, div: 2.3 },
  { symbol: 'C',     name: 'Citigroup',        class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Financials',   px: 78,  mcap: 150e9,  pe: 11, div: 3.2 },
  { symbol: 'MRK',   name: 'Merck',            class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Healthcare',   px: 98,  mcap: 250e9,  pe: 14, div: 3.3 },
  { symbol: 'ABBV',  name: 'AbbVie',           class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Healthcare',   px: 185, mcap: 325e9,  pe: 18, div: 3.2 },
  { symbol: 'LLY',   name: 'Eli Lilly',        class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Healthcare',   px: 870, mcap: 825e9,  pe: 62, div: 0.6 },
  { symbol: 'ABT',   name: 'Abbott Labs',      class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Healthcare',   px: 118, mcap: 205e9,  pe: 28, div: 1.9 },
  { symbol: 'TMO',   name: 'Thermo Fisher',    class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Healthcare',   px: 530, mcap: 205e9,  pe: 28, div: 0.3 },
  { symbol: 'CVX',   name: 'Chevron',          class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Energy',       px: 158, mcap: 290e9,  pe: 14, div: 4.1 },
  { symbol: 'COP',   name: 'ConocoPhillips',   class: 'us-stock', exch: 'NYSE',   ccy: 'USD', sector: 'Energy',       px: 105, mcap: 130e9,  pe: 12, div: 3.1 },
  // --- ETFs ---
  { symbol: 'SPY',   name: 'S&P 500 ETF',      class: 'etf',      exch: 'ARCA',   ccy: 'USD', sector: 'Broad US',     px: 545, mcap: 540e9,  pe: 25, div: 1.3 },
  { symbol: 'QQQ',   name: 'Nasdaq-100 ETF',   class: 'etf',      exch: 'NASDAQ', ccy: 'USD', sector: 'US Tech',      px: 470, mcap: 290e9,  pe: 30, div: 0.6 },
  { symbol: 'VT',    name: 'Total World ETF',  class: 'etf',      exch: 'ARCA',   ccy: 'USD', sector: 'Global',       px: 115, mcap: 38e9,   pe: 20, div: 1.9 },
  { symbol: 'TLT',   name: '20+ Yr Treasury',  class: 'etf',      exch: 'NASDAQ', ccy: 'USD', sector: 'Bonds',        px: 94,  mcap: 48e9,   pe: null, div: 3.9 },
  { symbol: 'GLD',   name: 'Gold ETF',         class: 'etf',      exch: 'ARCA',   ccy: 'USD', sector: 'Commodity',    px: 220, mcap: 66e9,   pe: null, div: 0 },
  { symbol: 'VOO',   name: 'Vanguard S&P 500', class: 'etf',      exch: 'ARCA',   ccy: 'USD', sector: 'Broad US',     px: 560, mcap: 630e9,  pe: 25, div: 1.2 },
  { symbol: 'IWM',   name: 'Russell 2000 ETF', class: 'etf',      exch: 'ARCA',   ccy: 'USD', sector: 'US Small Cap', px: 225, mcap: 68e9,   pe: 18, div: 1.1 },
  { symbol: 'DIA',   name: 'Dow Jones ETF',    class: 'etf',      exch: 'ARCA',   ccy: 'USD', sector: 'Broad US',     px: 430, mcap: 34e9,   pe: 24, div: 1.6 },
  { symbol: 'EFA',   name: 'MSCI EAFE ETF',    class: 'etf',      exch: 'ARCA',   ccy: 'USD', sector: 'International',px: 85,  mcap: 55e9,   pe: 16, div: 2.7 },
  { symbol: 'EEM',   name: 'MSCI Emerging Markets ETF', class: 'etf', exch: 'ARCA', ccy: 'USD', sector: 'Emerging Markets', px: 46, mcap: 18e9, pe: 13, div: 2.9 },
  { symbol: 'XLK',   name: 'Technology Sector ETF', class: 'etf', exch: 'ARCA',   ccy: 'USD', sector: 'US Tech',      px: 235, mcap: 72e9,   pe: 30, div: 0.6 },
  { symbol: 'XLF',   name: 'Financial Sector ETF', class: 'etf',  exch: 'ARCA',   ccy: 'USD', sector: 'US Financials',px: 48,  mcap: 48e9,   pe: 15, div: 1.7 },
  { symbol: 'XLE',   name: 'Energy Sector ETF',class: 'etf',      exch: 'ARCA',   ccy: 'USD', sector: 'US Energy',    px: 92,  mcap: 32e9,   pe: 14, div: 3.2 },
  { symbol: 'ARKK',  name: 'ARK Innovation ETF',class:'etf',      exch: 'ARCA',   ccy: 'USD', sector: 'Thematic',     px: 55,  mcap: 6e9,    pe: null, div: 0 },
  { symbol: 'VNQ',   name: 'Real Estate ETF',  class: 'etf',      exch: 'ARCA',   ccy: 'USD', sector: 'Real Estate',  px: 90,  mcap: 34e9,   pe: 35, div: 3.8 },
  // --- MOEX (Russian equities) ---
  { symbol: 'SBER',  name: 'Sberbank',         class: 'moex',     exch: 'MOEX',   ccy: 'RUB', sector: 'Financials',   px: 315, mcap: 7100e9, pe: 4, div: 10.5 },
  { symbol: 'GAZP',  name: 'Gazprom',          class: 'moex',     exch: 'MOEX',   ccy: 'RUB', sector: 'Energy',       px: 128, mcap: 3030e9, pe: 3, div: 0 },
  { symbol: 'LKOH',  name: 'Lukoil',           class: 'moex',     exch: 'MOEX',   ccy: 'RUB', sector: 'Energy',       px: 6900,mcap: 4780e9, pe: 4, div: 12.1 },
  { symbol: 'GMKN',  name: 'Nornickel',        class: 'moex',     exch: 'MOEX',   ccy: 'RUB', sector: 'Materials',    px: 108, mcap: 1650e9, pe: 8, div: 6.4 },
  { symbol: 'YDEX',  name: 'Yandex',           class: 'moex',     exch: 'MOEX',   ccy: 'RUB', sector: 'Technology',   px: 4200,mcap: 1620e9, pe: 18, div: 0 },
  { symbol: 'ROSN',  name: 'Rosneft',          class: 'moex',     exch: 'MOEX',   ccy: 'RUB', sector: 'Energy',       px: 570, mcap: 5850e9, pe: 4, div: 9.5 },
  { symbol: 'NVTK',  name: 'Novatek',          class: 'moex',     exch: 'MOEX',   ccy: 'RUB', sector: 'Energy',       px: 1150,mcap: 3400e9, pe: 7, div: 7.0 },
  { symbol: 'MGNT',  name: 'Magnit',           class: 'moex',     exch: 'MOEX',   ccy: 'RUB', sector: 'Consumer',     px: 7200,mcap: 700e9,  pe: 11, div: 8.0 },
  { symbol: 'TATN',  name: 'Tatneft',          class: 'moex',     exch: 'MOEX',   ccy: 'RUB', sector: 'Energy',       px: 680, mcap: 1450e9, pe: 6, div: 11.0 },
  { symbol: 'CHMF',  name: 'Severstal',        class: 'moex',     exch: 'MOEX',   ccy: 'RUB', sector: 'Materials',    px: 1350,mcap: 1600e9, pe: 7, div: 9.0 },
  { symbol: 'PLZL',  name: 'Polyus',           class: 'moex',     exch: 'MOEX',   ccy: 'RUB', sector: 'Materials',    px: 13500,mcap: 1830e9, pe: 9, div: 4.5 },
  { symbol: 'MTSS',  name: 'MTS',              class: 'moex',     exch: 'MOEX',   ccy: 'RUB', sector: 'Communication',px: 215, mcap: 430e9,  pe: 9, div: 12.0 },
  // --- Crypto ---
  { symbol: 'BTC',   name: 'Bitcoin',          class: 'crypto',   exch: 'Crypto', ccy: 'USD', sector: 'Layer 1',      px: 61000, mcap: 1200e9, pe: null, div: 0 },
  { symbol: 'ETH',   name: 'Ethereum',         class: 'crypto',   exch: 'Crypto', ccy: 'USD', sector: 'Layer 1',      px: 3350,  mcap: 402e9,  pe: null, div: 0 },
  { symbol: 'SOL',   name: 'Solana',           class: 'crypto',   exch: 'Crypto', ccy: 'USD', sector: 'Layer 1',      px: 148,   mcap: 68e9,   pe: null, div: 0 },
  { symbol: 'BNB',   name: 'BNB',              class: 'crypto',   exch: 'Crypto', ccy: 'USD', sector: 'Exchange',     px: 585,   mcap: 86e9,   pe: null, div: 0 },
  { symbol: 'XRP',   name: 'XRP',              class: 'crypto',   exch: 'Crypto', ccy: 'USD', sector: 'Payments',     px: 2.2,   mcap: 128e9,  pe: null, div: 0 },
  { symbol: 'ADA',   name: 'Cardano',          class: 'crypto',   exch: 'Crypto', ccy: 'USD', sector: 'Layer 1',      px: 0.85,  mcap: 30e9,   pe: null, div: 0 },
  { symbol: 'DOGE',  name: 'Dogecoin',         class: 'crypto',   exch: 'Crypto', ccy: 'USD', sector: 'Meme',         px: 0.22,  mcap: 32e9,   pe: null, div: 0 },
  { symbol: 'AVAX',  name: 'Avalanche',        class: 'crypto',   exch: 'Crypto', ccy: 'USD', sector: 'Layer 1',      px: 35,    mcap: 14e9,   pe: null, div: 0 },
  { symbol: 'DOT',   name: 'Polkadot',         class: 'crypto',   exch: 'Crypto', ccy: 'USD', sector: 'Layer 1',      px: 7.5,   mcap: 10e9,   pe: null, div: 0 },
  { symbol: 'LINK',  name: 'Chainlink',        class: 'crypto',   exch: 'Crypto', ccy: 'USD', sector: 'Oracle',       px: 18,    mcap: 11e9,   pe: null, div: 0 },
  { symbol: 'LTC',   name: 'Litecoin',         class: 'crypto',   exch: 'Crypto', ccy: 'USD', sector: 'Payments',     px: 95,    mcap: 7e9,    pe: null, div: 0 },
  // --- FX & commodities ---
  { symbol: 'EURUSD',name: 'Euro / US Dollar', class: 'fx',       exch: 'FX',     ccy: 'USD', sector: 'Major',        px: 1.085, mcap: null, pe: null, div: 0 },
  { symbol: 'USDJPY',name: 'US Dollar / Yen',  class: 'fx',       exch: 'FX',     ccy: 'JPY', sector: 'Major',        px: 157.4, mcap: null, pe: null, div: 0 },
  { symbol: 'GBPUSD',name: 'Pound / US Dollar',class: 'fx',       exch: 'FX',     ccy: 'USD', sector: 'Major',        px: 1.272, mcap: null, pe: null, div: 0 },
  { symbol: 'AUDUSD',name: 'Aussie / US Dollar',class:'fx',       exch: 'FX',     ccy: 'USD', sector: 'Major',        px: 0.655, mcap: null, pe: null, div: 0 },
  { symbol: 'USDCAD',name: 'US Dollar / Loonie',class:'fx',       exch: 'FX',     ccy: 'CAD', sector: 'Major',        px: 1.365, mcap: null, pe: null, div: 0 },
  { symbol: 'USDCHF',name: 'US Dollar / Franc',class: 'fx',       exch: 'FX',     ccy: 'CHF', sector: 'Major',        px: 0.885, mcap: null, pe: null, div: 0 },
  { symbol: 'USDCNY',name: 'US Dollar / Yuan', class: 'fx',       exch: 'FX',     ccy: 'CNY', sector: 'Major',        px: 7.15,  mcap: null, pe: null, div: 0 },
  { symbol: 'XAUUSD',name: 'Gold Spot',        class: 'commodity',exch: 'CMDTY',  ccy: 'USD', sector: 'Metals',       px: 2330,  mcap: null, pe: null, div: 0 },
  { symbol: 'XAGUSD',name: 'Silver Spot',      class: 'commodity',exch: 'CMDTY',  ccy: 'USD', sector: 'Metals',       px: 29.5,  mcap: null, pe: null, div: 0 },
  { symbol: 'WTI',   name: 'Crude Oil (WTI)',  class: 'commodity',exch: 'CMDTY',  ccy: 'USD', sector: 'Energy',       px: 81.5,  mcap: null, pe: null, div: 0 },
  { symbol: 'NATGAS',name: 'Natural Gas',      class: 'commodity',exch: 'CMDTY',  ccy: 'USD', sector: 'Energy',       px: 3.1,   mcap: null, pe: null, div: 0 },
  { symbol: 'COPPER',name: 'Copper',           class: 'commodity',exch: 'CMDTY',  ccy: 'USD', sector: 'Materials',    px: 4.3,   mcap: null, pe: null, div: 0 },
  { symbol: 'WHEAT', name: 'Wheat',            class: 'commodity',exch: 'CMDTY',  ccy: 'USD', sector: 'Agriculture',  px: 5.6,   mcap: null, pe: null, div: 0 },
  // World indices — chart lines and reference rows, not composite members.
  { symbol: 'FTSE100',name: 'FTSE 100 (London)',      class: 'index', exch: 'LSE',   ccy: 'GBP', sector: 'Index', px: 8200,  mcap: null, pe: null, div: 0 },
  { symbol: 'HSI',    name: 'Hang Seng (Hong Kong)',  class: 'index', exch: 'HKEX',  ccy: 'HKD', sector: 'Index', px: 17500, mcap: null, pe: null, div: 0 },
  { symbol: 'N225',   name: 'Nikkei 225 (Tokyo)',     class: 'index', exch: 'TSE',   ccy: 'JPY', sector: 'Index', px: 38500, mcap: null, pe: null, div: 0 },
  { symbol: 'DAX',    name: 'DAX 40 (Frankfurt)',     class: 'index', exch: 'XETRA', ccy: 'EUR', sector: 'Index', px: 18200, mcap: null, pe: null, div: 0 },
  { symbol: 'STOXX50',name: 'Euro Stoxx 50',          class: 'index', exch: 'EU',    ccy: 'EUR', sector: 'Index', px: 4900,  mcap: null, pe: null, div: 0 },
  { symbol: 'SHCOMP', name: 'Shanghai Composite',     class: 'index', exch: 'SSE',   ccy: 'CNY', sector: 'Index', px: 3050,  mcap: null, pe: null, div: 0 },
  { symbol: 'EMRG',   name: 'Emerging Markets (EEM)', class: 'index', exch: 'NYSE',  ccy: 'USD', sector: 'Index', px: 43,    mcap: null, pe: null, div: 0 },
];

const DAYS = 260; // ~1 trading year
const MS_DAY = 86400000;
const today = Date.UTC(2026, 6, 13); // Mon 2026-07-13

// Annualized vol by class — crypto/commodities noisier than blue chips.
const VOL = { 'us-stock': 0.28, etf: 0.16, moex: 0.42, crypto: 0.75, fx: 0.09, commodity: 0.30 };

function rsi(closes, period = 14) {
  let gain = 0, loss = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gain += d; else loss -= d;
  }
  if (loss === 0) return 100;
  const rs = (gain / period) / (loss / period);
  return Math.round(100 - 100 / (1 + rs));
}

const universe = [];
for (const a of UNIVERSE) {
  const rand = rng(hash(a.symbol));
  const vol = (VOL[a.class] ?? 0.2) / Math.sqrt(252);
  const drift = (rand() - 0.45) * 0.0006; // slight per-name trend
  // Build a walk ENDING at a.px so latest price matches the fundamentals row.
  const rets = [];
  for (let i = 0; i < DAYS; i++) rets.push(drift + (rand() * 2 - 1) * vol);
  const cum = rets.reduce((s, r) => s + r, 0);
  let p = a.px / Math.exp(cum); // start price
  const ohlc = [];
  const closes = [];
  for (let i = 0; i < DAYS; i++) {
    const t = today - (DAYS - 1 - i) * MS_DAY;
    const open = p;
    p = p * Math.exp(rets[i]);
    const close = p;
    const hi = Math.max(open, close) * (1 + rand() * vol * 0.7);
    const lo = Math.min(open, close) * (1 - rand() * vol * 0.7);
    const v = Math.round((0.6 + rand()) * (a.mcap ? a.mcap / a.px / 400 : 1e6));
    const r = (x) => a.class === 'fx' ? +x.toFixed(4) : +x.toFixed(2);
    ohlc.push([t, r(open), r(hi), r(lo), r(close), v]);
    closes.push(close);
  }
  const last = closes[closes.length - 1];
  const prev = closes[closes.length - 2];
  const yearAgo = closes[0];
  writeFileSync(join(PRICES, `${a.symbol}.json`), JSON.stringify({ symbol: a.symbol, ccy: a.ccy, sample: true, ohlc }));
  universe.push({
    symbol: a.symbol, name: a.name, class: a.class, exch: a.exch, ccy: a.ccy, sector: a.sector,
    price: +last.toFixed(a.class === 'fx' ? 4 : 2),
    chg1d: +(((last - prev) / prev) * 100).toFixed(2),
    chgYTD: +(((last - yearAgo) / yearAgo) * 100).toFixed(1),
    mcap: a.mcap, pe: a.pe, div: a.div, rsi: rsi(closes),
    asof: '2026-07-13', sample: true,
  });
}

enrich(universe, PRICES); // 52w range, % from high, MA50 distance, beta vs SPY
writeFileSync(join(DATA, 'universe.json'), JSON.stringify(universe, null, 0));
console.log(`seeded ${universe.length} instruments + price series → src/data/`);
