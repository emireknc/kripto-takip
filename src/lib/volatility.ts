import { LEARN } from "@/config/analysis";
import { atr } from "./indicators";
import type { Candle } from "./types";

/** Candles needed before the first estimate. */
export const VOLATILITY_WARMUP = 500;

const DAY = 86_400_000;

/** Solves A·w = b by elimination. */
function solve(A: number[][], b: number[]): number[] {
  const m = A.map((row, i) => [...row, b[i]]);
  const n = m.length;
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(m[r][i]) > Math.abs(m[pivot][i])) pivot = r;
    [m[i], m[pivot]] = [m[pivot], m[i]];
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const f = m[r][i] / m[i][i];
      for (let k = i; k <= n; k++) m[r][k] -= f * m[i][k];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

/**
 * Learns how strongly a coin is about to move, not where to. Calm and wild
 * periods last, and some hours are livelier than others, so unlike the
 * direction this can be learned.
 *
 * The returned function learns from moves over `h` candles that ended by candle
 * `until`, and gives the expected size of a move at candle i as a share of price.
 * On short timeframes it is simply the ATR.
 */
export function volatility(candles: Candle[]): (h: number, until: number) => (i: number) => number {
  const a = atr(candles);
  const step = candles[0].closeTime + 1 - candles[0].time;
  if (step < LEARN.volatilityFrom) return () => (i) => a[i] / candles[i].close;
  const sums = [0];
  candles.forEach((c, i) => sums.push(sums[i] + (i ? Math.log(c.close / candles[i - 1].close) ** 2 : 0)));
  /** Log of the typical move per candle between two candles. */
  const size = (after: number, to: number) => 0.5 * Math.log(Math.max(0, sums[to + 1] - sums[after + 1]) / (to - after) + 1e-12);
  const recent = candles.map((c, i) =>
    i < VOLATILITY_WARMUP ? [] : [1, Math.log(a[i] / c.close + 1e-9), ...[6, 24, 96, 480].map((n) => size(i - n, i))],
  );

  return (h, until) => {
    const row = (i: number) => {
      const middle = candles[i].closeTime + 1 + (h * (candles[i].closeTime + 1 - candles[i].time)) / 2;
      const hour = ((middle % DAY) / DAY) * 2 * Math.PI;
      const weekday = new Date(middle).getUTCDay();
      const weekend = weekday === 0 || weekday === 6 ? 1 : 0;
      return [...recent[i], Math.sin(hour), Math.cos(hour), Math.sin(2 * hour), Math.cos(2 * hour), weekend];
    };
    const k = 11;
    const A = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? 1 : 0)));
    const b = new Array<number>(k).fill(0);
    for (let i = VOLATILITY_WARMUP; i + h <= until; i++) {
      const x = row(i);
      const y = size(i, i + h);
      for (let u = 0; u < k; u++) {
        b[u] += x[u] * y;
        for (let v = 0; v < k; v++) A[u][v] += x[u] * x[v];
      }
    }
    const w = solve(A, b);
    return (i) => Math.exp(row(i).reduce((s, v, j) => s + v * w[j], 0));
  };
}
