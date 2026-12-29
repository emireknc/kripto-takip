---
name: model-exam
description: Rules for testing any new model, feature or data source in Kripto Takip (ranges, touch chances, direction, zones). Use before trying an idea that should make the site's estimates better.
---

1. **Write the rule first.** Before looking at any result, state what is measured, on which period, and the smallest gain that counts. Say it to the user.
2. **Compete with the real code.** Compare with what the site shows now, by calling its code (`lab/champion.ts` shows how), not with a copy or a weak stand-in.
3. **Learn only from the past.** A lesson may use an outcome only once it is over: with a horizon of h candles, leave out the last h. Change the future in a test and check that nothing moves.
4. **Judge on unseen data**, at least 12 months and all 8 coins. Hours and coins move together, so draw whole weeks to see how much could be luck.
5. **Count the attempts.** The more ideas are tried on one period, the easier one passes by luck. Report every idea tried, also the failed ones.
6. **Then run it in the shadow.** A pass in the past only earns a place in `lab/shadow.py` under a new VERSION and START. It reaches the site after passing on days that came later, and after the user agrees.
7. **Report plainly.** Give the size of the gain and its uncertainty. Never call a range or volatility gain a better direction forecast; no direction method has beaten a coin flip here.

Already tried: see "How the learning works" and "The shadow model" in `README.md`. The brother's trades never go into this public repo or its workflows.
