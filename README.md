# Kripto Takip

A Turkish-language site for following Binance USDT pairs: live charts with drawing tools, a long/short score with reasons, liquidations, a risk calculator, news with a daily summary, and price alerts. It only reads public data. It places no orders and never asks for API keys.

## Setup

Needs Node.js 20.9 or newer. There are no environment variables.

```
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests
npm run typecheck
npm run lint
npm run build
```

## Deploying

The site runs on Vercel's free plan at https://kripto-takip-sable.vercel.app. Anyone with the link can open it; search engines are asked not to list it. `vercel.json` puts the server function in Frankfurt (`fra1`).

```
npx vercel login
npx vercel link
npx vercel --prod
```

## Where things are

| Path | Contents |
|---|---|
| `src/config/analysis.ts` | Every weight, threshold and assumption |
| `src/lib/` | Indicators, levels, score, backtest, liquidation maths, with tests |
| `src/lib/binance/` | REST client (back-off, request limit) and WebSocket client (reconnect) |
| `src/lib/news/sentiment.ts` | `analyzeSentiment()`: replace its body to connect an AI model |
| `src/lib/news/digest.ts` | `summarizeDay()`: the daily summary; replace its body to connect an AI model |
| `src/lib/drawings.ts` | Geometry of every drawing tool, shared by painting and clicking |
| `src/components/drawingLayer.ts` | Paints drawings on the chart and handles mouse, touch and keyboard |
| `src/state/` | Live prices, watchlist, analyses, liquidations, alerts |
| `src/data/events.json` | Economic calendar, editable by hand |
| `src/data/coinNames.json` | Coin names used to match news |

## Data sources

Binance is called directly from the visitor's browser. All endpoints below sent `Access-Control-Allow-Origin: *` when tested on 2026-12-22, so there is no proxy, and Vercel's region does not affect Binance data.

- Spot REST (`api.binance.com`): `exchangeInfo`, `ticker/24hr`, `klines`
- USDT-M futures REST (`fapi.binance.com`): `time`, `exchangeInfo`, `ticker/24hr`, `klines`, `premiumIndex`, `fundingInfo`, `openInterestHist`, `globalLongShortAccountRatio`
- Futures streams (`wss://fstream.binance.com/market/stream`): klines, mark price, mini tickers, liquidations
- Spot streams (`wss://stream.binance.com:9443/stream`): klines, mini tickers
- News RSS, read on the server and cached for 150 seconds: CoinDesk, Cointelegraph, Decrypt, CryptoSlate, The Block, Bitcoin Magazine
- News translation, only when the visitor presses the button: MyMemory (`api.mymemory.translated.net`), called from the browser without a key
- Calendar: Federal Reserve, BEA, and the White House schedule of principal economic indicators for 2027 (CPI and employment)

### Editing the calendar

Each entry in `events.json` has a local `date` and `time` with its `timeZone`; the site converts it to Turkey time. The list ends in December 2027. The Fed calls its dates tentative until the preceding meeting, so check them now and then. PCE dates for 2027 are left out because they could not be read reliably from the official table.

## How the analysis works

- Only closed candles are used. Open interest snapshots are matched to candles by time.
- If a component has no data, its weight is spread over the others and the page names it.
- Backtest: the signal comes from a candle's close and trades at the next open; higher-timeframe candles count only once closed. Fees are 0.05% per side. Funding and slippage are not included, so real results may be worse.
- Liquidation zones assume new positions opened wherever open interest rose, split over 10x/25x/50x/100x. They are estimates, not exchange data.

## Known gaps

- Anyone whose network blocks Binance will see errors instead of data; the site does not route around that.
- Binance publishes at most one liquidation per coin per second, so totals are lower than reality. They reset when the page reloads.
- Alerts work only while the site is open. Phones may pause background tabs. iPhone browsers support notifications only for sites added to the home screen, which this site is not set up for; alerts still show on the page.
- Watchlist, alerts and settings stay in one browser and do not sync between devices.
- Scrolling back loads older candles, up to about 12,000 per timeframe.
- Drawings are saved in the browser per coin and shown on every timeframe. Clearing the browser's site data deletes them, and they do not sync between devices. Undo works until the page is reloaded.
- The daily summary groups headlines by keywords and attaches a fixed, general sentence about the possible effect. It does not understand the news and is not a forecast.
- Suggestions follow the coins opened on this site in the last 7 days, not real trades: the site has no access to a Binance account. Only the 20 busiest futures coins are checked.
- Coins with a futures market show futures only; there is no switch to their spot chart.
- The risk calculator does not know the exact maintenance margin tier of each coin, because Binance requires an account for it. The rate can be edited.
- News is in English with a translate button. The free translation service has a daily limit per visitor; after that the page offers a Google Translate link. Machine translations can be wrong. News labels come from simple keyword rules that are often wrong.
