import type { Candle } from "./types";

/** Test helper: candles from closes, opening at the previous close. */
export function fromCloses(closes: number[], step = 900_000, start = 0, wick = 0, volume = 100): Candle[] {
  return closes.map((close, i) => {
    const open = i ? closes[i - 1] : close;
    const time = start + i * step;
    return {
      time,
      closeTime: time + step - 1,
      open,
      close,
      high: Math.max(open, close) + wick,
      low: Math.min(open, close) - wick,
      volume,
    };
  });
}
