import { useSyncExternalStore } from "react";
import { loadCoins, loadTickers, type Ticker } from "@/lib/binance/api";
import { createStore } from "@/lib/store";
import type { Coin } from "@/lib/types";

export const coins = createStore<{ list: Coin[]; byId: Map<string, Coin>; error: string | null }>({
  list: [],
  byId: new Map(),
  error: null,
});

/** Tickers change many times per second, so each row subscribes to its own coin. */
const tickers = new Map<string, Ticker>();
const listeners = new Map<string, Set<() => void>>();
export const tickerVersion = createStore(0);

export const getTicker = (id: string) => tickers.get(id);

export function putTickers(entries: [string, Ticker][]) {
  for (const [id, t] of entries) {
    tickers.set(id, t);
    listeners.get(id)?.forEach((l) => l());
  }
  tickerVersion.set((v) => v + 1);
}

export function useTicker(id: string): Ticker | undefined {
  return useSyncExternalStore(
    (fn) => {
      const set = listeners.get(id) ?? new Set();
      listeners.set(id, set.add(fn));
      return () => set.delete(fn);
    },
    () => tickers.get(id),
    () => undefined,
  );
}

/** Repeats `run` until it succeeds; reports each failure. */
export function untilDone(run: () => Promise<void>, onError: (message: string) => void): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  const go = async (delay: number) => {
    try {
      await run();
    } catch (e) {
      if (stopped) return;
      onError(e instanceof Error ? e.message : "Bilinmeyen hata");
      timer = setTimeout(() => go(Math.min(delay * 2, 60_000)), delay);
    }
  };
  void go(5_000);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

export function startMarket(): () => void {
  const stops = [
    untilDone(
      async () => {
        const list = await loadCoins();
        coins.set({ list, byId: new Map(list.map((c) => [c.id, c])), error: null });
      },
      (error) => coins.set((p) => ({ ...p, error })),
    ),
    // A coin is either futures or spot here, never both, so prices cannot mix.
    untilDone(
      async () => {
        const [list, futures] = await Promise.all([loadCoins(), loadTickers("futures")]);
        const ids = new Set(list.filter((c) => c.market === "futures").map((c) => c.id));
        putTickers(futures.filter(([id]) => ids.has(id)));
      },
      () => {},
    ),
    untilDone(
      async () => {
        const [list, spot] = await Promise.all([loadCoins(), loadTickers("spot")]);
        const ids = new Set(list.filter((c) => c.market === "spot").map((c) => c.id));
        putTickers(spot.filter(([id]) => ids.has(id)));
      },
      () => {},
    ),
  ];
  return () => stops.forEach((s) => s());
}
