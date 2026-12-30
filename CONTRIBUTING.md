# Contributing

Ideas and corrections are welcome. For anything larger than a small fix, please open an issue first.

1. `npm install`, then `npm run dev`.
2. Before a pull request, run `npm test`, `npm run typecheck` and `npm run lint`. The same checks run on GitHub.
3. After a change in `public/eklenti/app.js`, run `npm run pack:extension` and include the new packages.

## House rules

- **No promises.** Anything estimated is called an estimate. A new estimate needs a test on unseen data, with the rule for passing written down before looking at the result. Add the outcome to [docs/NOTES.md](docs/NOTES.md), also when it failed.
- **Both languages.** Text in the extension and its panel goes through `say("Türkçe", "English")`.
- **Leave `extension/` alone** unless there is no other way: a change there makes everyone install it again.
- **Read less.** The extension reads the coin, the timeframe and the visitor's own drawings, never CoinGlass's market data.

If the panel says it cannot read the chart, CoinGlass has probably changed its page. Please use the matching issue form.
