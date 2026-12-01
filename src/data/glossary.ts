// Reference glossary for the /glossary page + the app's Glossary tab.
// Plain-English, market-neutral. `weight` (1–3) marks the most-looked-up terms;
// the higher the weight, the bigger it shows in the "Start here" word cloud.
export interface Term { term: string; abbr?: string; group: string; def: string; weight?: number; }

export const GLOSSARY: Term[] = [
  // ---- Basics: the words a beginner meets first ----
  { term: 'Stock', abbr: 'Share', group: 'Basics', weight: 3, def: 'A unit of ownership in a company. Own one share and you own a tiny slice of the business and its future profits.' },
  { term: 'Exchange-Traded Fund', abbr: 'ETF', group: 'Basics', weight: 3, def: 'A basket of assets that trades like a single stock. The cheap, one-click way to own a whole index or theme.' },
  { term: 'Index', group: 'Basics', weight: 2, def: 'A measured basket of stocks standing in for a market — e.g. the S&P 500 tracks 500 large US companies.' },
  { term: 'Index Fund', group: 'Basics', weight: 2, def: 'A fund that simply mirrors an index instead of picking stocks. Low fees, broad exposure — the default for most long-term investors.' },
  { term: 'Dividend', group: 'Basics', weight: 3, def: 'A slice of profit a company pays out to shareholders, usually quarterly. Cash return you get without selling.' },
  { term: 'Bull Market', group: 'Basics', weight: 2, def: 'A sustained rise in prices and optimism. "Being bullish" = expecting things to go up.' },
  { term: 'Bear Market', group: 'Basics', weight: 2, def: 'A sustained fall, usually 20%+ from the peak. "Being bearish" = expecting things to go down.' },
  { term: 'Compound Interest', group: 'Basics', weight: 3, def: 'Earning returns on your past returns. Small gains snowball over years — the single most important force in investing.' },
  { term: 'Ticker', group: 'Basics', weight: 1, def: 'The short symbol a security trades under — AAPL for Apple, VOO for the Vanguard S&P 500 ETF.' },
  { term: 'Broker', group: 'Basics', weight: 1, def: 'The firm or app that places your buy and sell orders on an exchange and holds your assets.' },
  { term: 'Blue Chip', group: 'Basics', weight: 1, def: 'A large, established, financially sound company with a long track record. Lower drama, steadier returns.' },
  { term: 'Initial Public Offering', abbr: 'IPO', group: 'Basics', weight: 2, def: 'The first time a company sells shares to the public and starts trading on an exchange.' },

  // ---- Fundamentals: valuing a business ----
  { term: 'Price / Earnings', abbr: 'P/E', group: 'Fundamentals', weight: 3, def: 'Share price ÷ earnings per share. How many years of current profit you pay for one share. Lower can mean cheaper — or a struggling business.' },
  { term: 'Market Capitalisation', abbr: 'Market cap', group: 'Fundamentals', weight: 3, def: 'Share price × shares outstanding. The market’s price tag for the whole company.' },
  { term: 'Dividend Yield', group: 'Fundamentals', weight: 2, def: 'Annual dividend per share ÷ price, as a percent. Income return before any price change.' },
  { term: 'Earnings Per Share', abbr: 'EPS', group: 'Fundamentals', weight: 2, def: 'Net profit attributed to each share. The denominator engine behind P/E.' },
  { term: 'Price / Book', abbr: 'P/B', group: 'Fundamentals', weight: 1, def: 'Price ÷ book value (assets minus liabilities) per share. Below 1 can mean the market values it under its balance sheet.' },
  { term: 'Return on Equity', abbr: 'ROE', group: 'Fundamentals', weight: 1, def: 'Profit ÷ shareholder equity. How efficiently the company turns owners’ money into earnings.' },
  { term: 'Earnings', group: 'Fundamentals', weight: 1, def: 'A company’s profit for a period. Quarterly "earnings" reports move prices the most.' },

  // ---- Technical: reading the chart ----
  { term: 'Relative Strength Index', abbr: 'RSI', group: 'Technical', weight: 2, def: 'Momentum oscillator, 0–100. Above 70 is often called overbought, below 30 oversold. A tendency, not a signal.' },
  { term: 'Moving Average', abbr: 'MA', group: 'Technical', weight: 2, def: 'Average close over N days, smoothing noise to show trend. 50- and 200-day are the common ones.' },
  { term: 'Volatility', group: 'Technical', weight: 3, def: 'How much a price swings, usually annualised standard deviation of returns. Higher = wider range of outcomes.' },
  { term: 'VWAP', group: 'Technical', weight: 1, def: 'Volume-weighted average price — the day’s average price weighted by how much traded at each level. Where trading actually clustered.' },
  { term: 'Bollinger Bands', group: 'Technical', weight: 1, def: 'A moving average with bands two standard deviations above and below. Price near the edges hints at stretch.' },

  // ---- Risk: not blowing up ----
  { term: 'Diversification', group: 'Risk', weight: 3, def: 'Spreading capital across assets that don’t move together, lowering portfolio swings for the same expected return.' },
  { term: 'Drawdown', group: 'Risk', weight: 2, def: 'Peak-to-trough drop of a portfolio or asset. Max drawdown is the worst such fall over a period.' },
  { term: 'Sharpe Ratio', group: 'Risk', weight: 2, def: 'Return above the risk-free rate ÷ volatility. Return earned per unit of risk taken.' },
  { term: 'Position Sizing', group: 'Risk', weight: 1, def: 'How much capital to put in one trade so a stop-loss costs only a fixed % of the account.' },
  { term: 'Beta', group: 'Risk', weight: 1, def: 'How much a stock moves relative to the market. Beta 1 = moves with it; above 1 = swings more.' },
  { term: 'Risk / Reward', group: 'Risk', weight: 1, def: 'Potential gain to a target ÷ potential loss to a stop. Below 1 means you risk more than the trade can return.' },

  // ---- Trading: getting in and out ----
  { term: 'Order Types', group: 'Trading', weight: 2, def: 'Market (fill now at best price), Limit (fill only at your price or better), Stop (becomes a market order once a trigger price is hit).' },
  { term: 'Bid / Ask Spread', group: 'Trading', weight: 2, def: 'Gap between the best buy and best sell price. A hidden cost that widens in illiquid names.' },
  { term: 'Liquidity', group: 'Trading', weight: 2, def: 'How easily you can buy or sell without moving the price. Big names are liquid; thin ones aren’t.' },
  { term: 'Short Selling', group: 'Trading', weight: 2, def: 'Borrowing a stock to sell now and buy back later, betting the price falls. Losses are unlimited if it rises.' },
  { term: 'Stop-Loss', group: 'Trading', weight: 2, def: 'A pre-set sell order that caps a loss by exiting once the price drops to your line.' },
];
