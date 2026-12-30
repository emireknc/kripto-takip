# Kripto Takip: handoff (30 December 2026)

Only what the repo does not say. Read `README.md` first: it covers the code map, data sources, how the analysis, the learning and the extension work, test results and known gaps.
**Public:** the user decided on 28 December 2026 that this file is kept in the repo. Never write keys, passwords or email addresses here.

## Start here

**First, ask for every permission at once.** The user does not want to be asked again and again: "Benden tek seferde istesin, ben hepsini art arda vereyim." So make your first message one short Turkish list, and wait for the yes in the new chat. This file is not that yes. Ask for:
- changing the project's files, and running programs, tests and a local server on the computer;
- committing and pushing to `main` for the work they ask for, which publishes the site at once;
- a hidden (headless) Edge for testing on CoinGlass, since they do not want browser windows opened;
- saving test trades under a random code on the live site and removing them;
- reading GitHub, Vercel and Supabase pages in the app's side browser, signed in by them.

Whatever tool prompts the app itself shows depend on the permission mode the user picks there; say so, and trigger the ones you foresee early, one after another. After the yes, work on without asking and report what was published. Still ask each time for: passwords and keys (they type those), anything that costs money, deleting data or files that cannot be brought back, changes to account or security settings, sending messages to others, and anything outside this project.

**State:** all code is finished, on `main` (`fa3ac21`) and **live**. Only this note may still be uncommitted in the project folder. Next:

1. **Ask how the brother's install of 2.0.1 went** in Opera GX, which I could not test. Good signs: his extensions page says 2.0.1, and a card opens beside the pointer after choosing Long Position and clicking the chart.
2. **An unclear wish of the brother:** "şuradan yapmışım gibi saysın ve kapatmışım gibi saysın". The user will ask him. Typing the entry in the calculator and the exit under "Kapattım" may already cover it. Do not build anything before that is clear.
3. **Check the nightly job** on GitHub (Actions → Shadow model): the first scheduled run is due on 30 December at 10:23 UTC, 13:23 in Turkey.
4. Then "Open items" below; the first ones are gaps I found and the user has not decided on.

## People and purpose
- The user (Emir) builds this for their brother, a short-term leveraged Binance trader. The user is not the trader and relays the brother's wishes, partly by voice, so some messages contain misheard words.
- The brother does everything on CoinGlass: drawings, liquidation levels, choosing coins. He opened our site only for news and does not draw on it. That is why the extension exists. He uses **Opera GX**. His trades usually last 1 or 2 hours, sometimes 4.
- What the brother asked for: read his CoinGlass drawings and learn from them, save only through a confirm button, show where liquidations are densest with a long/short hint, and find coins standing at support/resistance. All built except learning from his drawings.
- The user also puts the project on their CV. I wrote the text in Turkish and English; it names AI-assisted development, and I advised keeping that line.

## What the user told me
- Reply in **Turkish** ("türkçe konuş"; this overrides the "English" line in the global CLAUDE.md), short and in plain words.
- Ask them for personal facts, such as which address to commit with, instead of looking them up.
- Never open an external browser (Edge etc.) on their computer. Use the app's built-in browser pane.
- They will not pay: the 5 dollar Chrome Web Store fee was refused, so no store package is needed.
- **No more installs.** The brother should install the extension one last time (2.0.1); after that every change must reach him by itself. So do not touch `extension/` without a strong reason.
- Keep it simple: as little typing as possible, a click on the chart and one button.
- A typed entry price counts as entered at once.
- The promo video is dropped ("video işini sal"). The old one on their computer shows outdated screens.
- A separate "Günlük" page in the menu was offered and not wanted for now.
- The learning system must run by itself, for free, 24/7. Nobody should have to do anything daily, and it should reach the site once its results are better.
- "Şimdi değil" to preparing for interview questions about the project.
- Talked about on a voice call: the extension could get its own branch "later". Not done; everything is on `main`, and the live extension now loads from `main`.

## Rules from the original spec
- UI entirely in Turkish; code, comments, commits and README in English.
- Futures (USDT-M) and 15m by default; 1m is chart-only. Dark theme, good on phone and desktop.
- Free data only; no core feature may need a paid service or an API key. Monitoring and analysis only: no orders, no Binance account connection, never ask for API keys.
- Never show fake or sample data (the demo page `/eklenti/demo` is labelled as an example). Say in the UI when loading fails, and retry. Label every estimate "tahmini".
- Never use the retired `wss://fstream.binance.com/ws` or `/stream`; never mix `/market` and `/public` streams on one connection.
- `analyzeSentiment()` stays the single place that labels news, so an AI model can replace it later.
- "If something does not work, tell me. Do not make it look as if it works."

## Honesty line kept so far
- No method tried has predicted direction better than a coin flip. Never promise profit or a direction. What holds up is the touch chance and the 80% range. The new model improves only how far the price may move, and only a little.
- Method for new model ideas: fix the rule first, test on unseen past data, ship only if it helps, show the result in the UI. The steps are in `.claude/skills/model-exam`.
- The brother's trades can teach which of *his* trades do well. They do not improve market direction or the touch chances. First summary at 10 results, habits around 50-100, a personal model at a few hundred at the earliest, with no guarantee. He was asked to save every trade he really opens, losers too, and to set his own leverage in the panel (starts at 10x). His trades never go into this public repo or its workflows.

## State
- Live: https://kripto-takip-sable.vercel.app (`/eklenti` install, `/eklenti/demo`, `/eklenti/gizlilik`). Code: https://github.com/emireknc/kripto-takip, **public**.
- **Every push to `main` publishes by itself** in under a minute. Vercel builds only `main` ("Only build production"). It also changes what runs on the brother's CoinGlass page, so test before pushing. Pushing needs the user's yes.
- Other branches: `shadow-record` (nightly comparison), `shadow-model` (newest model), `claude/bold-fermi-14f9k7` (old, nothing unique).

**Built on 29 December**
- "Günlüğe ekle" says what was saved and where, can be undone, and explains a refusal.
- Touch chances for 1, 2 and 4 hours on every chart, tested on 12 months (README).
- The server follows open journal trades every hour instead of every four.
- Trades end at the estimated liquidation when that comes before the stop. The real exit price can be typed and corrected. Deleting asks first.
- Extension: a small card beside the pointer when a Long/Short box is drawn or clicked, with one button to save. 2.0.1 is a shell that loads `public/eklenti/app.js` from the site.

**Checked on the live site:** 128 tests, lint and build pass. The downloaded 2.0.1 ran in headless Edge on the real CoinGlass page: code from the site, card, dragging, saving to the server, undo. With the site's file missing, the packed copy started. A test trade was followed by the hourly server run with no page open. Test trades were removed.

**Not tested:** Opera and Opera GX; the server closing a real trade at target, stop or liquidation (only in unit tests); a real learned length being switched on.

## Dates
- 30 December 2026: the model's estimates start to count.
- 31 December 2026: CoinGlass closes its old chart (`/tv`). The extension works only on Legend.
- About 2 January 2027: first nightly score.
- About 7 January: the site's own live record is long enough to look at. Until then, leave the site's own method alone.
- Early March 2027: first verdict on the new model after 60 days, then every 30 days.

## Model results that are not in the README
- First round, against an approximate copy of the site's method on 12 unseen months: 1.35% less range error over 4 hours (8 of 8 coins, 80.2% held), which passed; 0.8% over 12 hours and 0.5% over 48, which did not. The error in the expected size of moves was 9 to 13% lower. The README has the later and stricter round against the site's real code.
- Learning nightly from three years of data follows arXiv 2406.08041 (1,445 stocks), which favours daily relearning and 2.5 to 4 years.
- Supabase's free plan holds 500 MB and pauses a project after a week without activity. The new estimates take about 20 MB a year.
- An always-on server would need a card (Oracle), so GitHub Actions was chosen.

## Traps
- **Extension code and localhost:** browsers block a script that an extension's separate world adds, except from localhost. A test against a local server passed while the live version silently used its packed copy (2.0.0). Always check on the live site that `#kripto-takip-app` is still in the page.
- **Testing the extension:** headless Edge with `--load-extension`, `--disable-features=DisableLoadExtensionCommandLineSwitch,LocalNetworkAccessChecks` and a new profile folder each run, driven over the DevTools protocol, works on the real CoinGlass Legend. It opens no window. The panel's shadow root is closed, so the test makes `attachShadow` open first. My scripts were in a temporary folder and may be gone.
- CoinGlass selects a box only by its lines and dots; `app.js` adds clicks inside the box. The chart data sits in the page's React state and can change without notice.
- **After changing `app.js`** run `npm run pack:extension`, so that the packed copy matches. Raise the version only when `extension/` changed, because that asks for a new install.
- **Do not tell anyone to remove the extension before updating:** that deletes the journal code. Copy the new files over the old folder and press reload.
- **The journal on the site** is on the home page, right column, under "Önemli takvim". It stays empty until the visitor opens "Günlüğün tamamını sitede aç" in the extension's panel and presses "Bağla".
- `.env.local`, `.vercel/` and `refs/backup/before-noreply` may exist in an older copy of the folder on the user's computer. The backup ref holds old history with the user's real email: never push it.
- `SUPABASE_SECRET_KEY` lives only in Vercel's settings. The user enters keys and passwords themself.
- **Commit author:** the address on the newest commits of `main` (`git log -1 --format=%ae origin/main`). The user chose it and Vercel looks at it; do not rewrite it, also when a hook asks.
- **Pushing:** `GCM_INTERACTIVE=never git push` works from the user's computer without a prompt; `gh` is not installed. The project folder has no `node_modules`; I tested in a clone elsewhere.
- **The user's network blocked Binance on 28 December**, so the panel said "Binance'e ulaşılamadı". It is not a bug, and it worked on the 29th.
- **Cloud sessions:** Binance refuses their location (451) and CoinGlass answers automated browsers with 404, so live calculations cannot be tested there.
- On a fresh clone `npm run typecheck` fails until `npm run build` has run once. Use the production build to look at pages.
- The free Vercel plan gives about 4 CPU hours a month and the four-hourly record uses about half: keep new server work small.
- A fake Supabase for testing `runRecord` needs the column default `done: false`.
- Messages from voice calls contain misheard words. Take a call record as background, not as a request.

## Open items
1. **Gaps, proposed and not decided:** tests do not stop a bad push from going live, which matters more now that the extension loads from `main`; no alarm if the hourly run or the record stops; no backup or export of the journal; no rate limit on the open journal endpoint; alerts only while the site is open; results are not summarised by leverage or timeframe.
2. **Two-step sign-in** on GitHub and Vercel: advised, because those accounts now control code on the brother's CoinGlass page. Not confirmed.
3. **First card is slow:** the numbers take 10 to 15 seconds the first time.
4. **Trend lines:** the card opens only for Long/Short boxes. The user wondered about trend lines and was going to ask the brother.
5. **Better touch chances:** the new model judges the size of moves better, so it might improve them. Offered, not tested, not requested. Follow `model-exam`.
6. **Make the site look like CoinGlass:** wanted by the user, after the brother has tried the extension. Dense dark tables, market summary on top, coin list with price, funding, open interest, long/short ratio and liquidations. Do not copy their logo or design; Binance data only.
7. **Learning from the brother's drawings:** the data is stored, nothing learns from it yet. First test whether the places he marks hold better than random places.
8. **News labels:** measure again on new headlines. Of 100 read, 57 matched, 64 after fixing the word list on those same headlines, so that figure flatters it.
9. **Stores: dropped.** `store/` still holds a package without outside code, in case that changes.
10. Proposed, never decided: latest news and liquidations at the top of the home page, drawing tools behind a "Çizim" button, liquidation totals kept across reloads, funding and slippage in the tests.
