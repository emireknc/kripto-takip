import { useEffect, useMemo } from "react";
import { useStore } from "@/lib/store";
import { analyses, analysisKey, track } from "./analyses";
import { coins, getTicker, tickerVersion } from "./market";
import { watchlist } from "./settings";

export const BUSIEST_TF = "1h";
/** Busiest coins checked. More would cost too many Binance requests. */
export const CHECKED = 20;
const STABLE = new Set(["USDC", "FDUSD", "TUSD", "USDE", "USD1", "RLUSD", "DAI"]);

/** Keeps the 1h analyses of the busiest futures coins loaded. */
export function useBusiest(): { checked: string[]; done: number } {
  const { list } = useStore(coins);
  const ready = useStore(tickerVersion) > 0 && list.length > 0;
  const watched = useStore(watchlist);
  const results = useStore(analyses);
  // Fixed for the visit: re-ranking by volume every second would reload analyses.
  const checked = useMemo(
    () =>
      ready
        ? list
            .filter((c) => c.market === "futures" && !c.tradfi && !STABLE.has(c.base))
            .sort((a, b) => (getTicker(b.id)?.volume ?? 0) - (getTicker(a.id)?.volume ?? 0))
            .slice(0, CHECKED)
            .map((c) => c.id)
        : [],
    [ready, list],
  );
  const done = checked.filter((id) => results[analysisKey(id, BUSIEST_TF)]).length;
  // The watchlist comes first; then two coins at a time, so results appear one by one.
  const watchlistReady = watched.every((id) => results[analysisKey(id, "15m")]);
  const started = watchlistReady || done > 0 ? Math.min(checked.length, done + 2) : 0;
  useEffect(() => {
    const stops = checked.slice(0, started).map((id) => track(analysisKey(id, BUSIEST_TF)));
    return () => stops.forEach((s) => s());
  }, [checked, started]);
  return { checked, done };
}
