import type { Candle, Side } from "./types";
import { VOLATILITY_WARMUP } from "./volatility";

/** Points kept of each distribution, so chances are known to about 0.1%. */
const POINTS = 1000;

/**
 * How far the price went against each side at its worst within `h` candles, on
 * every past occasion, rescaled to how lively the market is now. Sorted, as a
 * share of the entry price: drops for a long, rises for a short.
 */
export function adverseMoves(candles: Candle[], h: number, size: (i: number) => number): Record<Side, number[]> {
  const last = candles.length - 1;
  const long: number[] = [];
  const short: number[] = [];
  const now = size(last);
  for (let i = VOLATILITY_WARMUP; i + h <= last; i++) {
    let low = Infinity;
    let high = 0;
    for (let j = i + 1; j <= i + h; j++) {
      low = Math.min(low, candles[j].low);
      high = Math.max(high, candles[j].high);
    }
    const scale = now / size(i);
    long.push((1 - low / candles[i].close) * scale);
    short.push((high / candles[i].close - 1) * scale);
  }
  const thin = (list: number[]) => {
    list.sort((a, b) => a - b);
    return Array.from({ length: POINTS }, (_, k) => list[Math.floor(((k + 0.5) / POINTS) * list.length)]);
  };
  return { long: thin(long), short: thin(short) };
}

/** Estimated chance that the price moves at least `distance` (a share of the entry) against the position. */
export const touchChance = (moves: number[], distance: number) => moves.filter((m) => m >= distance).length / moves.length;
