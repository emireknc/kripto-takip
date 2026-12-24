import type { AnalysisTimeframe } from "@/lib/analysis";
import { loadKlines, serverNow } from "@/lib/binance/api";
import type { Learned } from "@/lib/learn";
import { estimateId, estimates, fresh, settle, type Estimate } from "@/lib/scorecard";
import { createPersistentStore } from "@/lib/store";
import { touchChance } from "@/lib/touch";
import type { Coin } from "@/lib/types";
import { coins } from "./market";

/** Oldest estimates are dropped beyond this, to spare the browser's storage. */
export const KEEP = 2000;
const DAY = 86_400_000;

/** Kept in this browser only, newest first. */
export const scorecard = createPersistentStore<Estimate[]>("scorecard.v1", [], (raw) => (Array.isArray(raw) ? raw : []));

/** Freezes what the site says now, so that it can be checked later. */
export function writeDown(coin: Coin, tf: AnalysisTimeframe, learned: Learned) {
  const list = fresh(scorecard.get(), estimates(coin, tf, learned, touchChance)).filter((e) => e.due > serverNow());
  if (list.length) scorecard.set((p) => [...list, ...p].slice(0, KEEP));
}

async function check() {
  const { byId, list } = coins.get();
  if (!list.length) return;
  // Five seconds for Binance to finish the last candle.
  const ready = scorecard.get().filter((e) => !e.result && e.due + 5_000 < serverNow());
  for (const e of ready) {
    const coin = byId.get(e.coinId);
    try {
      const done = coin ? settle(e, await loadKlines(coin, e.tf, e.candles, e.due - 1)) : null;
      // Without complete data there is nothing to check, for example after a delisting.
      if (!done && serverNow() - e.due < DAY) continue;
      const id = estimateId(e);
      scorecard.set((p) => p.flatMap((x) => (estimateId(x) !== id ? [x] : done ? [done] : [])));
    } catch {
      // Tried again on the next round.
    }
  }
}

export function startScorecard(): () => void {
  let timer: ReturnType<typeof setTimeout>;
  let stopped = false;
  const round = async () => {
    await check();
    if (!stopped) timer = setTimeout(round, 30_000);
  };
  timer = setTimeout(round, 8_000);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
