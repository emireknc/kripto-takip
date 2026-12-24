import { useMemo, useState } from "react";
import type { Analysis } from "@/lib/analysis";
import { liquidationZones, type LiqBin } from "@/lib/liquidation";
import { useTicker } from "./market";

/** Lowest and highest price seen since `asOf`; NaN before the first price. */
function useRange(id: string, asOf: number | undefined): [number, number] {
  const p = useTicker(id)?.price ?? NaN;
  const [range, setRange] = useState({ asOf, low: p, high: p });
  let next = range;
  if (range.asOf !== asOf || Number.isNaN(range.low)) {
    if (range.asOf !== asOf || !Number.isNaN(p)) next = { asOf, low: p, high: p };
  } else if (p < range.low || p > range.high) {
    next = { asOf, low: Math.min(p, range.low), high: Math.max(p, range.high) };
  }
  if (next !== range) setRange(next);
  return [next.low, next.high];
}

/** Estimated liquidation zones; null without open interest data, undefined while loading. */
export function useZones(id: string, data: Analysis | undefined): LiqBin[] | null | undefined {
  // Recomputed when a candle closes or the price leaves the last closed range.
  const [low, high] = useRange(id, data?.asOf);
  return useMemo(() => {
    if (!data) return undefined;
    if (!data.oi) return null;
    // Both extremes since the last close can have crossed zones.
    return liquidationZones(data.candles, data.oi, data.price, [low, high]);
  }, [data, low, high]);
}
