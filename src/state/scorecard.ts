import { useEffect, useMemo } from "react";
import type { AnalysisTimeframe } from "@/lib/analysis";
import { loadKlines, serverNow } from "@/lib/binance/api";
import type { Learned } from "@/lib/learn";
import { combine, estimateId, estimates, fresh, settle, type Estimate } from "@/lib/scorecard";
import { createPersistentStore, createStore, useStore } from "@/lib/store";
import { touchChance } from "@/lib/touch";
import type { Coin } from "@/lib/types";
import { coins } from "./market";

/** Oldest estimates are dropped beyond this, to spare the browser's storage. */
export const KEEP = 2000;
const DAY = 86_400_000;

/** What this browser wrote down itself, newest first. */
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

/** The record kept by the server, the same for everyone. */
const shared = createStore<{ list: Estimate[] | null; error: boolean }>({ list: null, error: false });
let users = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

async function refresh() {
  clearTimeout(timer);
  let ok = false;
  try {
    const res = await fetch("/api/scorecard", { signal: AbortSignal.timeout(20_000) });
    if (res.ok) {
      shared.set({ list: await res.json(), error: false });
      ok = true;
    }
  } catch {
    // Reported below.
  }
  if (!ok) shared.set((p) => ({ ...p, error: true }));
  if (users) timer = setTimeout(refresh, ok ? 600_000 : 60_000);
}

export function useScorecard(): { list: Estimate[]; loading: boolean; error: boolean } {
  useEffect(() => {
    if (users++ === 0) void refresh();
    return () => {
      if (--users === 0) clearTimeout(timer);
    };
  }, []);
  const own = useStore(scorecard);
  const { list, error } = useStore(shared);
  const all = useMemo(() => combine(list ?? [], own), [list, own]);
  return { list: all, loading: !list && !error, error };
}
