# Kripto Takip: handoff (28 December 2026)

Only what the repo does not say. Read `README.md` first: it covers the code map, data sources, how the analysis and learning work, test results and known gaps.
**Public:** the user decided on 28 December 2026 that this file is kept in the repo. Never write keys, passwords or email addresses here.

## People and purpose
- The user (Emir) builds this for their brother, a short-term leveraged Binance trader. The user is not the trader and relays the brother's wishes, partly by voice, so some messages contain misheard words.
- The brother does everything on CoinGlass: drawings, liquidation levels, choosing coins. He opened our site only for news and does not draw on it. That is why the extension exists. He uses **Opera**.
- What the brother asked for: read his CoinGlass drawings and learn from them, save only through a confirm button, show where liquidations are densest with a long/short hint, and find coins standing at support/resistance. All built except learning from his drawings.
- The user also puts the project on their CV. I wrote the text in Turkish and English; it names AI-assisted development, and I advised keeping that line.

## What the user told me
- Reply in **Turkish** ("türkçe konuş"; this overrides the "English" line in the global CLAUDE.md), short and in plain words.
- Never open an external browser (Edge etc.) on their computer. Use the app's built-in browser pane.
- They will not pay: the 5 dollar Chrome Web Store fee was refused.
- "Şimdi değil" to preparing for interview questions about the project.
- Agreed: the extension should have its own branch for more order, to be arranged "later" (said on a voice call). Not done; everything is on `main`.

## Rules from the original spec (not in the repo)
- UI entirely in Turkish; code, comments, commits and README in English.
- Futures (USDT-M) and 15m by default; 1m is chart-only. Dark theme, good on phone and desktop.
- Free data only; no core feature may need a paid service or an API key. Monitoring and analysis only: no orders, no Binance account connection, never ask for API keys.
- Never show fake or sample data (the demo page `/eklenti/demo` is labelled as an example). Say in the UI when loading fails, and retry. Label every estimate "tahmini".
- Never use the retired `wss://fstream.binance.com/ws` or `/stream`; never mix `/market` and `/public` streams on one connection.
- `analyzeSentiment()` stays the single place that labels news, so an AI model can replace it later.
- "If something does not work, tell me. Do not make it look as if it works."

## Honesty line kept so far
- No method tried has predicted direction better than a coin flip. Never promise profit or a direction. What holds up is the touch chance and the 80% range.
- Method for new model ideas: fix the rule first, test on unseen past data, ship only if it helps, show the result in the UI.
- The brother's trades can teach which of *his* trades do well. They do not improve market direction or the touch chances. First summary at 10 results, habits around 50-100, a personal model at a few hundred at the earliest, with no guarantee. He was asked to save every trade he really opens, losers too, and to set his own leverage in the panel (starts at 10x).

## State
- Live: https://kripto-takip-sable.vercel.app (`/eklenti` install, `/eklenti/demo`, `/eklenti/gizlilik`). Code: https://github.com/emireknc/kripto-takip, **public**. Since 29 December `main` holds extension 1.3.1 and the learned model. To see whether the site has them too, look for 1.3.1 on `/eklenti` and for an answer from `/api/shadow`.
- The hourly database job works: 248 of 280 live-record estimates had settled by 28 December. The user was advised to leave the model alone until about 7 January while this record fills.
- Extension 1.3.0 is published. The user installed an earlier version for real and it worked. 1.3.0 was run only as code pasted into the real CoinGlass page: panel and button work.
- 1.3.1 keeps the panel open when the drawing cannot be read for a moment; before, it closed and reloaded. Checked as an unpacked install in Chromium with a stand-in for the CoinGlass page, as were the "unreadable" and old `/tv` messages.
- **Not tested:** 1.3.1 on the real CoinGlass page (it answers automated browsers with 404); Opera; the calculations since 1.3.0 (see the network note; Binance also refuses the cloud session's location); the server following a trade the brother saved.
- The brother's own install attempt in Opera failed for an unknown reason. Likely causes, since fixed: wrong inner folder, or being on a CoinGlass page where the button did not show.

## Traps
- **This computer's network blocked Binance on 28 December** (TLS reset, also Bybit and OKX), so the panel said "Binance'e ulaşılamadı". It is not a bug. I did not build a way around the block; that is the user's decision.
- **Deploying:** on 29 December the user said they connected the repository to Vercel, so that a push to `main` publishes the site. Vercel rejects commits written with the GitHub private address in the older history; since 28 December new commits carry the address the user chose. If a push does not publish, deploy from a temporary worktree:
  1. `git worktree add --detach <temp> main`, and copy `.vercel` into it.
  2. Amend the commit there with author and committer set to the address from `git log -1 --format=%ae refs/backup/before-noreply`. Never push that commit.
  3. Run `vercel deploy --prod --yes < /dev/null`. The CLI is not on PATH: `$(npm config get cache)/_npx/69f9afb961c37556/node_modules/@vercel/vc-native-win32-x64/bin/vercel.exe`.
  4. Wait about 6 s before checking; the first request may still get the old version.
- `.vercel/`, `.env.local` and `refs/backup/before-noreply` exist only in this folder, not on GitHub. The backup ref holds the old history with the user's real email: never push it.
- `SUPABASE_SECRET_KEY` lives only in Vercel's settings. The user enters keys and passwords themself.
- Pushing works without a prompt: `GCM_INTERACTIVE=never git push`. `gh` is not installed. Cloud sessions can push too since 29 December (the Claude GitHub App is installed on this repo).
- To test the extension on CoinGlass from the built-in browser: scripts from localhost are blocked there, but the page can `fetch` the published zip, unzip it and run `panel.js` and `reader.js` with a stand-in for `chrome.storage`.
- `addons.opera.com` does not open in the built-in browser. bls.gov refuses automated requests; do not retry.
- CoinGlass closes its old chart (`/tv`) on 31 December 2026; the extension works only on Legend.

## Open items
1. **Stores: dropped for now.** On 28 December the user said no store package is needed, because they will not pay the 5 dollar fee. The extension is installed by hand; `store/` still holds 1.3.0. The package, screenshots and texts are ready in `store/` and in `Desktop\kripto-takip-magaza`. The user must open the account and submit; not submitted as far as I know. Opera may object that the panel is our website in a frame. Whether Opera charges a fee is unconfirmed; Edge is free.
2. **News labels:** measure again on new headlines. I read 100 headlines without seeing the labels: 57 matched, 64 after fixing the word list on those same headlines, so that figure flatters it. "Yükseliş" was the weakest label. If it is still weak, discuss an AI model (free on a home PC, or a paid service).
3. **Make the site look like CoinGlass:** wanted by the user, to come after the brother has tried the extension. Dense dark tables, market summary on top, coin list with price, funding, open interest, long/short ratio and liquidations. Do not copy their logo or design; Binance data only.
4. **Learning from the brother's drawings:** the data is stored (line positions, leverage, timeframe, liquidation zones), nothing learns from it yet. First test whether the places he marks hold better than random places; only then search other coins for similar ones.
5. **Shadow model** (user's goal since 28 December: a system that learns better over time): built, see README. The user wants it to run by itself: live estimates in Supabase, comparison, and switching the site over when it passes, all without anyone doing anything. That is built; the site part works only after a deployment. First verdict after 60 days, around early March 2027. Untested idea: use its better volatility for the touch chances. Test ideas by `.claude/skills/model-exam`. The user will not pay and an always-on server would need a card (Oracle), so GitHub Actions was chosen.
6. Proposed, never decided: latest news and liquidations at the top of the home page, drawing tools behind a "Çizim" button, liquidation totals kept across reloads, funding and slippage in the tests, alerts while the site is closed.
