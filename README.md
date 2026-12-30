<div align="center">

<img src="store/icon.svg" width="88" alt="">

# Kripto Takip

**Draw a trade on a CoinGlass chart and see its risk beside it, before you enter.**

[![CI](https://github.com/emireknc/kripto-takip/actions/workflows/ci.yml/badge.svg)](https://github.com/emireknc/kripto-takip/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-6ea8fe)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![Manifest V3](https://img.shields.io/badge/extension-Manifest%20V3-2ebd85)

[Live site](https://kripto-takip-sable.vercel.app) · [Install the extension](https://kripto-takip-sable.vercel.app/eklenti#english) · [How it works](docs/NOTES.md) · [Türkçe](README.tr.md)

<img src="docs/images/card.png" alt="A Long box on a CoinGlass chart, with the Kripto Takip card beside it: the chance of touching the stop, the loss at the stop, the gain at the target and a button to add the trade to a journal">

</div>

A browser extension and a website for people who trade crypto futures with leverage on short timeframes. It started as a tool for one trader in the family, who already draws every trade as a box on CoinGlass. So the extension does not ask for a new habit: it reads that box and answers the questions that matter before the entry.

- **How likely is my stop to be hit** in the next 1, 2 and 4 hours?
- **What do I lose there, what do I gain at the target**, after fees, and how often must such a trade win to break even?
- **Does my liquidation come before my stop?**
- **Is something coming up** that could shake the price, such as US inflation figures or news about this coin?

It places no orders, asks for no API keys and never says "buy" or "sell".

## What it does

| | |
|---|---|
| **Risk card** | Opens by itself beside a drawn Long or Short box. Move the box and the numbers follow. |
| **Marks on the time axis** | US releases with expected and published figures, and news about the coins you follow, on the day it happens. |
| **Trade journal** | One press saves the trade. The server then follows whether target, stop or liquidation comes first, even with the computer off. |
| **Coins worth a look** | Busy coins standing at, or nearing, an often-touched support or resistance. |
| **Liquidation zones** | Estimated from open interest, and labelled as an estimate. |
| **Turkish and English** | Switch in the panel's title bar. A short guide shows everything on the chart itself. |

<table>
<tr>
<td width="50%"><img src="docs/images/news.png" alt="Yellow marks below the chart, with an open card about the US jobs report"></td>
<td width="50%"><img src="docs/images/panel.png" alt="The full panel beside the chart"></td>
</tr>
</table>

The [website](https://kripto-takip-sable.vercel.app) (in Turkish) has its own charts with drawing tools, a long/short score that explains itself, price alerts and a live record of its own estimates.

## Measured, not promised

The estimates are tested on data they have not seen, and for the newer tests the rule for passing was written down first. What failed stays in the [notes](docs/NOTES.md), next to what worked.

| Question | Result | Used? |
|---|---|---|
| Is the chance of touching a stop right? | Within 2.1 points of what happened (8 coins, one year) | Yes |
| Does the price stay in the 80% range? | 76–83% of the time | Yes |
| Can the direction be predicted? | 47–53%, no better than a coin toss | **No**, and the panel says so |
| Does the price bounce at support or resistance? | 49.5% of the time | Only as "look here" |
| Does it run to the densest liquidation zone first? | 52.9% (95% range 49.8–56.2%) | Shown together with that number |

A stronger model (LightGBM) trains every night on GitHub Actions and competes with the live one on days neither has seen. It replaces the live one only after passing a fixed exam.

## How it is built

```mermaid
flowchart LR
  subgraph browser[Browser]
    CG[CoinGlass chart] -- your own drawings --> APP[app.js]
    APP -- coin, box, language --> PANEL[Panel in an iframe]
    BRIDGE[bridge.js] -- journal code --> PANEL
  end
  BIN[(Binance public API)] --> PANEL
  PANEL -- saved trades --> API[Next.js on Vercel]
  API --> DB[(Supabase)]
  RSS[News and calendars] --> API
  AI[Gemini, then Groq] -- labels for news --> API
  API -- marks --> APP
  GHA[GitHub Actions, nightly model] --> API
```

- **Next.js 16, React 19, TypeScript, Tailwind 4**, Supabase, and Python with LightGBM for the nightly model.
- **Prices go straight from Binance to the browser**, with a shared request limit and back-off. The estimates are calculated in a web worker.
- **The CoinGlass page never gets the journal code.** A separate, isolated script hands it to the panel's own frame.
- **Failure is shown, not hidden.** If CoinGlass changes its page, the panel says it cannot read the chart instead of guessing.
- **Runs on free plans**, and works without any keys; those only add the shared record, the server's journal and AI labels.

| Path | Contents |
|---|---|
| [`public/eklenti/app.js`](public/eklenti/app.js) | What the extension does on CoinGlass |
| [`extension/`](extension) | The installed shell: manifest, `loader.js`, `bridge.js` |
| [`src/lib/`](src/lib) | Indicators, estimates, journal and news, with their tests |
| [`src/components/`](src/components) | The site and the panel |
| [`lab/`](lab) | The nightly model |

## Run it

Needs Node.js 20.9 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests
npm run typecheck && npm run lint
```

[`.env.example`](.env.example) lists the optional keys. [Developer notes](docs/NOTES.md) cover data sources, deployment and every measurement; [CONTRIBUTING](CONTRIBUTING.md) says how to help.

## Privacy

The extension only works on CoinGlass. It reads the coin, the timeframe and your own drawings. Nothing is saved until you press "Add to journal"; the trade is then stored under a random code, without a name or an account. [Full notice](https://kripto-takip-sable.vercel.app/eklenti/gizlilik)

## Please note

The estimates can be wrong and are not investment advice. Leveraged trades can lose all of your money. This project is not affiliated with CoinGlass or Binance; their names belong to their owners.

[MIT](LICENSE)
