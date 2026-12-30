# Developer notes

How the parts work, what was measured, what was tried and dropped, and what is known to be missing. The overview is in the [README](../README.md).

A Turkish-language site for following Binance USDT pairs: live charts with drawing tools, a long/short score with reasons, liquidations, a risk calculator, news with a daily summary, and price alerts. It only reads public data. It places no orders and never asks for API keys.

## Setup

Needs Node.js 20.9 or newer. It runs without environment variables; the optional ones are `SUPABASE_SECRET_KEY` (live record, journal, news labels), `GEMINI_API_KEY` and `GROQ_API_KEY` (AI labels for news).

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
| `src/lib/ai.ts` | The chain of free AI models: when one is out of quota the next answers |
| `src/lib/news/labels.ts` | AI labels for news (Turkish title, effect, reason), kept in Supabase; without a key or table the keyword rules stay |
| `src/lib/news/sentiment.ts` | `analyzeSentiment()`: the keyword rules |
| `src/lib/radar.ts`, `src/lib/figures.ts` | The marks under the CoinGlass chart: calendar dates, expected and published figures, news per coin |
| `src/lib/news/digest.ts` | `summarizeDay()`: the daily summary; replace its body to connect an AI model |
| `src/lib/learn.ts` | Learned suggestions and price ranges, run in `learn.worker.ts` |
| `src/lib/volatility.ts` | Learns how large the next moves are likely to be, for the ranges |
| `src/lib/forecast.ts` | Paths drawn on the chart, taken from similar moments in the past, with their track record |
| `src/lib/journal.ts` | Trade journal: follows trades and finds patterns in the results |
| `src/lib/scorecard.ts` | Live record: estimates written down before their outcome, checked afterwards |
| `src/lib/serverRecord.ts` | The part of the live record that the server keeps in Supabase |
| `extension/` | Browser extension for CoinGlass Legend, a shell: `loader.js` loads the site's `app.js`, `bridge.js` keeps the journal code |
| `public/eklenti/app.js` | What the extension does on CoinGlass: reads the chart, shows the card and the panel |
| `src/components/ExtensionPanel.tsx` | The page `/eklenti/panel` that the extension shows |
| `src/lib/serverJournal.ts` | Stores journals under a random code and follows open trades on the server |
| `src/lib/scan.ts` | Finds busy coins standing at an often-touched support or resistance |
| `lab/` | The shadow model, trained every night on GitHub; see below |
| `supabase/` | SQL for the tables and the hourly call |
| `src/lib/drawings.ts` | Geometry of every drawing tool, shared by painting and clicking |
| `src/components/drawingLayer.ts` | Paints drawings on the chart and handles mouse, touch and keyboard |
| `src/state/` | Live prices, watchlist, analyses, liquidations, alerts |
| `src/data/pastReleases.json` | Past US inflation, jobs and Fed dates the ranges learn from |
| `src/data/events.json` | Economic calendar, editable by hand |
| `src/data/coinNames.json` | Coin names used to match news |

## The CoinGlass extension

`extension/` works in Chromium browsers (Opera, Chrome, Edge). Visitors install it by hand from `/eklenti`, once. After that it updates itself: on every visit `loader.js` adds the site's `public/eklenti/app.js` to the CoinGlass page. **So a push to `main` changes what runs inside CoinGlass for everyone.** Whoever controls the site controls that page; guard the GitHub and Vercel accounts accordingly.

- Only a change in `extension/` needs a new install, so keep that folder small and leave it alone. The panel compares the installed version with `extension/manifest.json` and asks for an update only then.
- The package carries a copy of `app.js` for when the site's file cannot be loaded, for example if CoinGlass starts to forbid scripts from elsewhere.
- `app.js` reads the coin, the interval and the visitor's own drawings from CoinGlass Legend's React state. That is not a public interface: a change on their side breaks it, and the panel then says so. It does not read CoinGlass market data; their terms forbid bulk extraction.
- It shows `/eklenti/panel` in a frame: as a small card beside the pointer when a Long/Short box is drawn or clicked, and as the full panel on request. Each has a frame of its own, so the card also appears while the panel is open.
- Yellow marks above the date line come from `/api/radar?coins=…` every five minutes: calendar dates up to the end of `events.json` and news about the coin on screen and the followed ones. The followed coins and the choices stay in CoinGlass's local storage under `kripto-takip.v1`.
- The button for following a coin stands in a row that `app.js` adds inside CoinGlass's coin box, where the page has nothing to click. The panel's button stands beside it. Without that box both move onto the chart: the top right corner, or the bottom right when the chart is narrow and its price line reaches that corner. The guide's button is on the chart until it was opened once; after that it is below the journal in the panel.
- What someone types at the end of the guide goes to the `wishes` table through `/api/wish`. Until that works it waits in the browser and is sent again on the next visit.
- The extension and its panel speak Turkish and English (`say(tr, en)` in `app.js` and `src/lib/lang.ts`); the choice is kept in the browser. The rest of the site is Turkish. AI labels carry the reason in both languages.
- `bridge.js` hands the journal code straight to that frame. `app.js` runs inside the CoinGlass page, so it never gets the code.
- Each saved trade also stores what cannot be found later: the other drawings with their positions, the leverage, the timeframe and the densest liquidation zones. Nothing learns from these yet; that needs a few hundred finished trades.
- Nothing is saved until the visitor presses the save button. Journals are stored in the `trades` table under a random code that acts as the key: whoever has the code can read and change that journal.
- The `key` in the manifest is a public key that keeps the extension's id, and so its saved journal code, the same in whatever folder it is unpacked. Stores give their own id, so it is left out of the store package.
- After changing `app.js` run `npm run pack:extension`, so that the copy in the package is current. Raise the version in the manifest only when `extension/` itself changed. It writes `public/kripto-takip-eklenti.zip` for installing by hand and `store/kripto-takip-magaza.zip` for the stores, which forbid code from elsewhere: that one has no `loader.js`, and its name and description come from `store/_locales/`. Listing texts are in `store/listing.md`; the privacy notice is `/eklenti/gizlilik`.

## Data sources

Binance is called directly from the visitor's browser, except for the server's live record, which Vercel calculates in Frankfurt. All endpoints below sent `Access-Control-Allow-Origin: *` when tested on 2026-12-22, so there is no proxy, and Vercel's region does not affect Binance data.

- Spot REST (`api.binance.com`): `exchangeInfo`, `ticker/24hr`, `klines`
- USDT-M futures REST (`fapi.binance.com`): `time`, `exchangeInfo`, `ticker/24hr`, `klines`, `premiumIndex`, `fundingInfo`, `openInterestHist`, `globalLongShortAccountRatio`
- Futures streams (`wss://fstream.binance.com/market/stream`): klines, mark price, mini tickers, liquidations
- Spot streams (`wss://stream.binance.com:9443/stream`): klines, mini tickers
- News RSS, read on the server and cached for 150 seconds: CoinDesk, Cointelegraph, Decrypt, CryptoSlate, The Block, Bitcoin Magazine, the Federal Reserve's announcements, and CNBC Economy and Finance (only headlines about the US economy)
- News translation, only when the visitor presses the button: MyMemory (`api.mymemory.translated.net`), called from the browser without a key
- Figures: Forex Factory's export for this week (forecasts and previous values), BLS public API and the Fed's statement page (published values), read on the server without a key
- AI labels for news, only with a key: Google Gemini, then Groq; news texts are sent, nothing about visitors
- Calendar: Federal Reserve, BEA, and the White House schedule of principal economic indicators for 2027 (CPI and employment)

### The shared live record

Supabase calls `POST /api/scorecard/run` every hour. Once per four hours the site then checks finished estimates and writes new 1h ones for the 8 coins in `src/config/server.ts`; other calls only follow journal trades not looked at in the last ten minutes, so the open address cannot be used to waste processor time. Visitors read the result from `/api/scorecard`.

To set it up again: run `supabase/schema.sql` in the SQL editor, set the project address in `src/config/server.ts`, add the project's secret key to Vercel as `SUPABASE_SECRET_KEY`, deploy, then run `supabase/schedule.sql`. `supabase/news.sql` adds the tables for news labels and wishes. The tables hold no personal data and are closed to the public key.

### Editing the calendar

Each entry in `events.json` has a local `date` and `time` with its `timeZone`; the site converts it to Turkey time. The list ends in December 2027. The Fed calls its dates tentative until the preceding meeting, so check them now and then. PCE dates for 2027 are left out because they could not be read reliably from the official table.

## How the analysis works

- Only closed candles are used. Open interest snapshots are matched to candles by time.
- If a component has no data, its weight is spread over the others and the page names it.
- Backtest: the signal comes from a candle's close and trades at the next open; higher-timeframe candles count only once closed. Fees are 0.05% per side. Funding and slippage are not included, so real results may be worse.
- Liquidation zones assume new positions opened wherever open interest rose, split over 10x/25x/50x/100x. They are estimates, not exchange data.

## How the learning works

- For each past candle (up to 9,000) the site asks whether a trade with a target 3 ATR and a stop 2 ATR away would have reached the target first within 48 candles. A small logistic regression learns this from price and volume features.
- It learns from the oldest 70% and is examined on the rest, which it has not seen. Fees are included; funding and slippage are not. A side is called "kanıtlandı" only with at least 20 exam trades and an average clearly above zero.
- On 2026-12-24, none of BTC, ETH, SOL, BNB, XRP and DOGE on 15m, 1h and 4h passed that exam. The 80% price ranges held 76-83% of the time.
- The dashed paths on the chart are the median of what followed the 25 past moments most like now, separately for those that rose and fell. The panel shows how the last 90 such forecasts turned out.
- Direction could not be predicted: on 2026-12-24, ten settings scored 47-51% on 180 older days of six coins, and the best one 53% on the last 90 days. The range did hold about 80% of the time for BTC.
- Except on 15m, the ranges adapt to learned volatility: recent movement over several spans, the hour of the day and weekends. Compared with ATR alone on unseen data, the range error fell by 1-2% on 1h, 2-4% on 4h and 1-8% on 1d. On 5m the range error fell by 1.6% on the last 90 days, and ranges held 79% of the time. On 15m they held only 77.5%, below the 78% limit set beforehand, so 15m ranges keep ATR.
- The ranges also widen when a US inflation (CPI), jobs or Fed release falls inside them, except on 1d. With a release inside, the first 80% range (four candles) used to hold 41% of the time on 15m and 68% on 1h; it now holds 75% and 79%. On 5m it only improved from 36% to 51%, because 9,000 candles contain one or two releases of each kind. Other hours did not change.
- The risk calculator estimates how likely the price is to touch the stop or the liquidation price within a given time. It takes the worst move against the position after every past candle, rescales it to the current volatility and counts how many went that far (`src/lib/touch.ts`). It says nothing about direction.
- Exam of those chances on six coins, last 90 days: on 5m, 15m and 1h every group of estimates was within 5 points of what happened. Within reach of a US release, 5m and 15m rest on very few examples: on 15m the groups missed by up to about 10 points in either direction, and the panel says so. 4h failed that rule over 48 candles, so 4h and 1d charts used the 1h estimate until the risk calculator got its own spans (below). Chances under 3% are slightly too low on 1h: 1.6% estimated against 2.5% real over 48 hours. All timeframes use learned volatility for these chances. Before, 5m and 15m used ATR, and 1h was more accurate than 15m for the same four hours. The change lowered the error (Brier score) on the last 90 days by 1.5% ±0.7 on 15m and 1.1% ±0.4 on 5m. It did not help within reach of a US release.
- The risk calculator shows these chances for 1, 2 and 4 hours, always from 15m candles, because the trades it is used for last that long. Rule, fixed on 2026-12-29 before looking: every group of estimates within 5 points, and over 4 hours at most 1% worse than the 1h estimate shown until then. On 8 coins over the year to 2026-12-28, once a day, with stops 0.3 to 3% away, the largest gap in groups of at least 200 was 1.9 points over 1 hour, 1.8 over 2 and 2.1 over 4. Over 4 hours the Brier score was 0.3% lower than from 1h candles (-0.9 to +0.3%), so no real difference. One idea tried, one passed.
- Release dates: Fed dates and most 2025-2026 CPI and jobs dates come from official schedules. Part of the 2022-2024 CPI and jobs dates, and the jobs dates 2025-12-16 and 2026-01-09, were entered from memory and checked only against price jumps at that hour. Releases in `events.json` are recognised by name, so keep the wording when editing.
- Tried for the direction on 2026-12-24 and left out, because none beat chance on 360 older days: learning from six coins together, three years of history, fewer overlapping samples, combined features and five other target/stop pairs. The best of them lost 0.33R per trade on the last 90 days.
- It learns again at every candle close while the page is open. Nothing runs on a server: after days away, the missing candles are loaded from Binance.
- The live record ("Canlı karne") saves the ranges, the direction of the drawn forecast and the touch chances of a stop on each side as soon as they are calculated, and checks them against Binance candles when their time is up. Estimates of the same coin, timeframe and length never overlap. It gives a verdict only after 100 results from 14 different days, because coins move together.
- The journal follows trades added from a long or short box and stores the direction score and news mood of that moment. Patterns are described after 10 finished trades.

## The shadow model

`lab/shadow.py` is a stronger model for the price ranges (LightGBM, learning from 8 coins and 3 years of 1h candles together). `.github/workflows/shadow.yml` teaches it every night on GitHub, free for public repositories and without keys. It writes the comparison to the branch `shadow-record`, whose README shows the result in Turkish, and the newest model to `shadow-model` (one commit, replaced every night).

- **Live estimates:** with every four-hourly record run the server also calculates this model's ranges (`src/lib/shadow.ts`, about 10 ms per coin) and stores them in Supabase next to the site's own range of that moment, before the outcome is known: 144 a day, about 20 MB a year. Later runs fill in the outcome. The panel "Öğrenen model" on the home page shows them. They overlap, so they inform but do not decide.
- **Reaching the site:** when a length passes the nightly exam below, `/api/model` hands it out and the site uses it for that range on 1h charts of the 8 coins, without a new deployment. If a later verdict fails, or the model is more than 10 days old, the site returns to its own method.
- After changing the inputs in `lab/shadow.py`, change `src/lib/shadow.ts` too and run `python lab/fixture.py`; a test compares both.

- For each finished day it learns only from outcomes known when that day started, estimates all 24 hours, and is compared with the site's own code (`lab/champion.ts`). Both learn once a day here; the site itself learns at every candle. Counting starts on 2026-12-30. A day is scored about three days later, when its 48 hours are over.
- Rule, fixed on 2026-12-29: at least 1% less range error, not explained by luck (95%, drawing whole weeks), ranges holding 78-82%, better on 6 of 8 coins. Judged after 60 days and then every 30.
- On the past year (2025-12-26 to 2026-12-26, learning again every 30 days) the range error fell by 1.2% over 4 hours (0.7 to 1.6%, better on 8 of 8 coins), 0.8% over 16 hours (-0.1 to 1.5%) and 0.4% over 48 hours (-0.6 to 1.4%). Only 4 hours passed. On the last 21 of those days it was worse on all three.
- Ways to learn faster or from its own mistakes, tried on the same year against this model learning every 30 days, with at least 0.3% less error over 4 hours as the rule; none passed. Learning daily or weekly: 0.0%. One year of history instead of three: 0.3% worse. More weight for recent candles: 0.0%. More weight for its biggest mistakes: 0.0% over 4 hours, 0.5% worse over 48. Correcting the width after every miss: 0.2 to 16% worse. It learns nightly anyway, because that costs nothing.
- Also tried on that year: open interest, long/short ratios and funding added almost nothing over 4 hours, and giving the simple model three years of all coins did not help. It says nothing about direction.
- Data comes from Binance's public archive, a day late, because Binance refuses its live API in some countries where GitHub's machines may stand. Live liquidations are not in it.
- GitHub may stop scheduled runs after 60 days without activity in the repository; the Actions page then offers to turn them on again.

```
pip install -r lab/requirements.txt
python -m unittest discover lab
python lab/shadow.py backtest <folder> 365   # about 5 minutes
```

## Known gaps

- Learned suggestions do not use news, because adding a year of daily news tone (GDELT) to a BTC test did not clearly help: the average error fell from 2.80% to 2.72% and direction hits from 56% to 51% over 57 days. News mood and the visitor's own trades appear only in the journal statistics; they do not change the model.
- With many coins and timeframes, one can pass the exam by luck. "Kanıtlandı" is evidence, not a promise.
- The server keeps the live record only for 8 coins on 1h, because one coin takes about 4 s of processor time and Vercel's free plan includes about 4 hours a month. Everything else is written only while the site is open and stays in that browser, which keeps the last 2,000 estimates, and does not separate results from before and after a change to the model.
- Liquidation zones barely point to a direction: on 24 coins over 23 days the price reached the densest zone before the mirrored price in 52.9% of cases (95% range 49.8% to 56.2%). The panel shows the side together with that result.
- Support and resistance did not beat a coin flip either: on 6 coins over 525 days the price bounced in 49.5% of cases (47.5% to 51.5%). The scanner says where to look, not what to do.
- The server follows stored journal trades every hour; an open page does it every 20 seconds.
- The journal assumes fills exactly at the entry, target and stop. A trade added from the risk calculator counts as entered at once at the typed price; one added from a box on the site's own chart waits until the price gets there. When a candle touches both target and stop, it counts as a stop. Price moves in the minute a trade is added are not checked. When the estimated liquidation comes before the stop, the trade ends there and counts as a loss of 1R plus fees; the estimate uses the last price and the typed maintenance rate, while Binance uses the mark price. An exit price typed by the visitor outranks what the site found.
- Anyone whose network blocks Binance will see errors instead of data; the site does not route around that.
- Binance publishes at most one liquidation per coin per second, so totals are lower than reality. They reset when the page reloads.
- Alerts work only while the site is open. Phones may pause background tabs. iPhone browsers support notifications only for sites added to the home screen, which this site is not set up for; alerts still show on the page.
- Watchlist, alerts and settings stay in one browser and do not sync between devices.
- Scrolling back loads older candles, up to about 12,000 per timeframe.
- Drawings are saved in the browser per coin and shown on every timeframe. Clearing the browser's site data deletes them, and they do not sync between devices. Undo works until the page is reloaded.
- The daily summary groups headlines by keywords and attaches a fixed, general sentence about the possible effect. It does not understand the news and is not a forecast.
- The notes about events (hacks, delistings, listings, unlocks) follow published event studies collected with Gemini in December 2026 and not checked again here. Scheduled releases move prices both ways: they are warnings, not directions. News that no model has read is shown as not yet interpreted.
- Suggestions follow the coins opened on this site in the last 7 days, not real trades: the site has no access to a Binance account. Only the 20 busiest futures coins are checked.
- Coins with a futures market show futures only; there is no switch to their spot chart.
- The risk calculator does not know the exact maintenance margin tier of each coin, because Binance requires an account for it. The rate can be edited.
- News is in English with a translate button. The free translation service has a daily limit per visitor; after that the page offers a Google Translate link. Machine translations can be wrong. News labels come from simple keyword rules that are often wrong: on 100 headlines from December 2026, labelled by hand (by Claude) without seeing the site's labels, 57 matched. The rules were then corrected on those same headlines (64 match), so a fair new number needs new headlines.

## Publishing

Every push to `main` publishes. Vercel runs `npm test` before the build (`vercel.json`); when a test fails nothing is published and the old site stays up.

Vercel only accepts a deployment whose commit author is a team member, and this history uses GitHub's private address. So `vercel deploy --prod` runs from a temporary worktree whose last commit carries the Vercel account's address; that commit is never pushed.
