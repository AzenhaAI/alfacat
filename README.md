# AlfaCat

A personal markets analytics workbench — watchlists, a fundamentals + technicals
screener, a risk & scenario lab, and a reference glossary across US stocks, ETFs,
MOEX, crypto, FX and commodities. Static site, end-of-day data, every number sourced.

> **Not investment advice.** AlfaCat is a research tool. The screener ranks by
> transparent rules you set — it never hand-picks securities. You decide, you trade.

Lives at `azenha.ai/alfacat`. Sibling of
[BullDozer](https://azenha.ai/bulldozer).

## Stack

- [Astro](https://astro.build) static site, `base: /alfacat`
- No runtime, no keys on the client — data is pre-fetched to JSON at build time
- Design system shared with BullDozer (dark-first, teal accent)

## Pages

| Route | What it does |
|-------|--------------|
| `/` | Dashboard: watchlist movers, sparklines, per-class breakdown |
| `/screener` | Client-side filter/sort by class, P/E, dividend yield, RSI |
| `/ticker/[symbol]` | Instrument card: 1y price chart + 50-day MA + metrics |
| `/lab` | Position sizer + reward-to-risk calculator |
| `/glossary` | Plain-English reference glossary |

## Data

Keyless public end-of-day sources, refreshed daily (designed for a GitHub Action cron):

- **Stooq** — US equities, ETFs, FX, commodities
- **MOEX ISS** — Russian equities
- **CoinGecko** — crypto

```bash
npm install
npm run seed        # deterministic SAMPLE data so the site renders offline
npm run fetch:eod   # replace sample with real end-of-day data
npm run dev         # http://localhost:4321/alfacat
npm run build       # -> dist/
```

`src/data/universe.json` holds latest metrics per instrument;
`src/data/prices/<SYMBOL>.json` holds ~1y daily OHLCV.

## Deploy

Build and publish to Cloudflare Pages under `azenha.ai/alfacat`:

```bash
npm run build
# copy dist/ into the azenha.ai Pages project and `wrangler pages deploy`
```

## License

MIT
