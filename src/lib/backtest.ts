import { BACKTEST, TAKER_FEE } from "@/config/analysis";
import { combine, momentumAt, prepare, trendAt, volumeAt } from "./score";
import type { Candle, Direction } from "./types";

export interface BacktestResult {
  from: number;
  to: number;
  candles: number;
  trades: number;
  winRate: number | null;
  /** Fractions: 0.1 = +10%. */
  returnAfterFees: number;
  maxDrawdown: number;
  buyHold: number;
  buyHoldDrawdown: number;
}

/**
 * Candle-only part of the score. A signal from the close of candle i is
 * executed at the open of candle i+1. The higher timeframe is read only from
 * candles already closed at that moment. No leverage, full equity per trade.
 */
export function backtest(candles: Candle[], higher: Candle[], fee = TAKER_FEE): BacktestResult | null {
  const start = BACKTEST.warmup;
  if (candles.length < start + 2) return null;
  const s = prepare(candles);
  const h = prepare(higher);

  let hi = -1;
  let equity = 1; // realised
  let side = 0;
  let entry = 0;
  let trades = 0;
  let wins = 0;
  let peak = 1;
  let maxDrawdown = 0;

  const close = (price: number) => {
    const ratio = price / entry;
    const net = 1 + side * (ratio - 1) - fee * (1 + ratio);
    trades++;
    if (net > 1) wins++;
    equity = Math.max(0, equity * net);
    side = 0;
  };

  const first = candles[start + 1];
  let bhPeak = first.open;
  let bhDrawdown = 0;

  for (let i = start; i < candles.length - 1; i++) {
    while (hi + 1 < higher.length && higher[hi + 1].closeTime <= candles[i].closeTime) hi++;
    const score = combine({
      trend: trendAt(s, i),
      momentum: momentumAt(s, i),
      higherTrend: trendAt(h, hi),
      volume: volumeAt(s, i),
    });
    const want = sideOf(score?.direction ?? "neutral");
    const next = candles[i + 1];
    if (want !== side) {
      if (side !== 0) close(next.open);
      if (want !== 0) {
        side = want;
        entry = next.open;
      }
    }
    if (i + 1 === candles.length - 1 && side !== 0) close(next.close);
    const marked = side === 0 ? equity : equity * (1 - fee + side * (next.close / entry - 1));
    peak = Math.max(peak, marked);
    maxDrawdown = Math.max(maxDrawdown, 1 - marked / peak);
    bhPeak = Math.max(bhPeak, next.close);
    bhDrawdown = Math.max(bhDrawdown, 1 - next.close / bhPeak);
  }

  const last = candles[candles.length - 1];
  return {
    from: first.time,
    to: last.closeTime,
    candles: candles.length - start - 1,
    trades,
    winRate: trades ? wins / trades : null,
    returnAfterFees: equity - 1,
    maxDrawdown,
    buyHold: (last.close / first.open) * (1 - fee) - fee - 1,
    buyHoldDrawdown: bhDrawdown,
  };
}

const sideOf = (d: Direction) => (d === "long" ? 1 : d === "short" ? -1 : 0);
