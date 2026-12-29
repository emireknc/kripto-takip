# Kripto Takip: handoff (29 December 2026)

Only what the repo does not say. Read `README.md` first: it covers the code map, data sources, how the analysis and learning work, test results and known gaps.
**Public:** the user decided on 28 December 2026 that this file is kept in the repo. Never write keys, passwords or email addresses here.

## Start here

All code is finished and on `main`, but **the live site is still the old version**: it shows extension 1.3.0 and `/api/shadow` is a 404. Next, in this order:

1. **Connect GitHub to Vercel.** The user was doing this when the last chat ended. In Vercel, project `kripto-takip` → Settings → Git still showed an **Install** button, so Vercel's GitHub app was not installed yet. Install → account `emireknc` → Only select repositories → `kripto-takip`, then pick the repository in the list. The user signs in and confirms themself. They asked to do this in the app's side browser: a cloud session has no tool for that, a session on their computer does.
2. **Then set** Settings → Build and Deployment → Ignored Build Step → **Only build production**. Without it Vercel would also try to build `shadow-record` and `shadow-model`, which the nightly job pushes every day and which hold no site. This comes from a search of Vercel's docs and was not tried.
3. **Publish.** Connecting may not publish by itself; a push to `main` should. The branch `claude/bold-fermi-14f9k7` is ahead of `main` only by this note, so it makes a harmless first push. Pushing to `main` needs the user's yes. If nothing happens, or Vercel refuses the commit's author, publish from the user's computer (see "Deploying" under Traps).
4. **Check the live site.** This is the first time the new server code meets the real Supabase; so far it ran only against a simulated one. No SQL and no new key is needed.
   - `/eklenti` shows 1.3.1, and the home page has the panel "Öğrenen model".
   - `/api/shadow` answers with version `lgb-1`. After the next four-hourly run `waiting` is 24 (8 coins, 3 lengths), later about 136. The answer is cached for 30 minutes.
   - `/api/model` answers `null`. That is right until a length passes its exam.
   - `/api/scorecard`, the site's own record, keeps growing. On 29 December it held 344 estimates: 312 settled, 252 of them (81%) inside the 80% range.
   - Errors are in Vercel's logs after "Record run:"; those of the new model start with "Shadow:". If the site's own record breaks, put the previous deployment back in Vercel.
5. **Check the nightly job** on GitHub (Actions → Shadow model). Both runs so far were started by hand and succeeded. The first scheduled one is due on 30 December at 10:23 UTC, 13:23 in Turkey.

## People and purpose
- The user (Emir) builds this for their brother, a short-term leveraged Binance trader. The user is not the trader and relays the brother's wishes, partly by voice, so some messages contain misheard words.
- The brother does everything on CoinGlass: drawings, liquidation levels, choosing coins. He opened our site only for news and does not draw on it. That is why the extension exists. He uses **Opera**.
- What the brother asked for: read his CoinGlass drawings and learn from them, save only through a confirm button, show where liquidations are densest with a long/short hint, and find coins standing at support/resistance. All built except learning from his drawings.
- The user also puts the project on their CV. I wrote the text in Turkish and English; it names AI-assisted development, and I advised keeping that line.

## What the user told me
- Reply in **Turkish** ("türkçe konuş"; this overrides the "English" line in the global CLAUDE.md), short and in plain words.
- Ask them for personal facts, such as which address to commit with, instead of looking them up.
- Never open an external browser (Edge etc.) on their computer. Use the app's built-in browser pane.
- They will not pay: the 5 dollar Chrome Web Store fee was refused, so no store package is needed.
- The learning system must run by itself, for free, 24/7. Nobody should have to do anything daily, and it should reach the site once its results are better.
- "Şimdi değil" to preparing for interview questions about the project.
- Agreed: the extension should have its own branch for more order, to be arranged "later" (said on a voice call). Not done; everything is on `main`.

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

| Branch | Holds |
|---|---|
| `main` | Everything, at `9c6280b` |
| `claude/bold-fermi-14f9k7` | The same plus this note |
| `shadow-record` | The nightly comparison; its README shows the result in Turkish |
| `shadow-model` | The newest model, one commit, replaced every night |

**Built on 28 and 29 December**
- Extension 1.3.1: the panel stays open when the drawing cannot be read for a moment. Before, it closed and reloaded.
- The learning model (README, "The shadow model"). GitHub teaches it every night and compares it with the site. Every four hours the server stores its estimates in Supabase before the outcome is known, 144 a day. A length that passes its exam is used by the site by itself, and dropped again if it later fails.
- `.claude/skills/model-exam`: the rules for testing any new idea.

**Checked:** 114 site tests, 6 Python tests, lint, types and build pass. The site's copy of the model gives the same numbers as the Python one. In a simulated four-hourly run the estimates were stored and settled, and a failed model download did not stop the site's own record. 1.3.1 ran as an unpacked install in Chromium on a stand-in for the CoinGlass page, including its messages for an unreadable drawing and for the old `/tv` chart. The code of 1.3.0, pasted into the real CoinGlass page, showed the panel and the button. The user installed an earlier version for real and it worked.

**Not tested:** the new server code with the real Supabase; publishing by a push; the scheduled nightly run; 1.3.1 on the real CoinGlass page; Opera; the calculations with live Binance data since 1.3.0; the server following a trade the brother saved. The brother's own install attempt in Opera failed for an unknown reason. Likely causes, since fixed: wrong inner folder, or being on a CoinGlass page where the button did not show.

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
- **Deploying** from the user's computer, as long as a push does not publish. Vercel rejects commits written with the GitHub private address in the older history.
  1. `git fetch origin`, then `git worktree add --detach <temp> origin/main` (the local `main` may be behind), and copy `.vercel` into it.
  2. Amend the commit there with author and committer set to the address from `git log -1 --format=%ae refs/backup/before-noreply`. Never push that commit. If the newest commit on `main` already carries that address, skip this step.
  3. Run `vercel deploy --prod --yes < /dev/null`. The CLI is not on PATH: `$(npm config get cache)/_npx/69f9afb961c37556/node_modules/@vercel/vc-native-win32-x64/bin/vercel.exe`. `vercel git connect` should connect the repository from the command line.
  4. Wait about 6 s before checking; the first request may still get the old version.
- `.vercel/`, `.env.local` and `refs/backup/before-noreply` exist only in the folder on the user's computer, not on GitHub. The backup ref holds the old history with the user's real email: never push it.
- `SUPABASE_SECRET_KEY` lives only in Vercel's settings. The user enters keys and passwords themself.
- **Commit author:** the address the user chose, the one on the newest commits of `main` (`git log -1 --format=%ae origin/main`). In cloud sessions a stop hook asks to rewrite commits to another address. Do not: the user decided this, and Vercel looks at the author.
- **Pushing:** from the user's computer `GCM_INTERACTIVE=never git push` works without a prompt, and `gh` is not installed. Cloud sessions can push too, because the Claude GitHub App is installed on this repo.
- **The user's network blocked Binance on 28 December** (TLS reset, also Bybit and OKX), so the panel said "Binance'e ulaşılamadı". It is not a bug. I did not build a way around the block; that is the user's decision.
- **Cloud sessions:** Binance refuses their location (451) and CoinGlass answers automated browsers with 404, so live calculations cannot be tested there. Binance's public archive works. `vercel.com` is not on the allowed hosts; the live site is. There is no side browser and no access to the user's files.
- On a fresh clone `npm run typecheck` fails until `npm run build` has run once, because the build generates the page types.
- To look at a page in a browser, use the production build: under `next dev` the panel did not become usable inside the extension's frame. An old `next dev` may also still hold the port.
- A fake Supabase for testing `runRecord` needs the column default `done: false`. Without it nothing seems to settle.
- To test the extension on CoinGlass from the built-in browser: scripts from localhost are blocked there, but the page can `fetch` the published zip, unzip it and run `panel.js` and `reader.js` with a stand-in for `chrome.storage`.
- `addons.opera.com` does not open in the built-in browser. bls.gov refuses automated requests; do not retry.

## Open items
1. **After publishing:** steps 4 and 5 of "Start here".
2. **Better touch chances:** the new model judges the size of moves better, so it might improve the chance that a stop is touched. Offered, not tested, not requested yet. Follow `model-exam`.
3. **Make the site look like CoinGlass:** wanted by the user, to come after the brother has tried the extension. Dense dark tables, market summary on top, coin list with price, funding, open interest, long/short ratio and liquidations. Do not copy their logo or design; Binance data only.
4. **Learning from the brother's drawings:** the data is stored (line positions, leverage, timeframe, liquidation zones), nothing learns from it yet. First test whether the places he marks hold better than random places; only then search other coins for similar ones.
5. **News labels:** measure again on new headlines. I read 100 headlines without seeing the labels: 57 matched, 64 after fixing the word list on those same headlines, so that figure flatters it. "Yükseliş" was the weakest label. If it is still weak, discuss an AI model (free on a home PC, or a paid service).
6. **Stores: dropped.** The extension is installed by hand. `store/` and `Desktop\kripto-takip-magaza` still hold the package, screenshots and texts for 1.3.0. If it ever comes back: Edge is free, Opera's fee is unconfirmed, and Opera may object that the panel is our website in a frame.
7. Proposed, never decided: latest news and liquidations at the top of the home page, drawing tools behind a "Çizim" button, liquidation totals kept across reloads, funding and slippage in the tests, alerts while the site is closed.
