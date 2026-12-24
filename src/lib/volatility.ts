import { LEARN } from "@/config/analysis";
import { atr } from "./indicators";
import { RELEASE_KINDS, RELEASES, type Release } from "./releases";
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
 * periods last, some hours are livelier than others, and US figures shake the
 * market at times known in advance. So unlike the direction this can be learned.
 *
 * The returned function learns from moves over `h` candles that ended by candle
 * `until`, and gives the expected size of a move at candle i as a share of price.
 * With `simple` it is the ATR, adjusted only for the releases.
 */
export function volatility(
  candles: Candle[],
  releases: Release[] = RELEASES,
  simple = false,
): (h: number, until: number) => (i: number) => number {
  const a = atr(candles);
  const step = candles[0].closeTime + 1 - candles[0].time;
  // Releases before the first known one would look like ordinary hours.
  const known = releases.length > 0 && candles[0].time >= releases[0].time && step < DAY;
  const times = known ? RELEASE_KINDS.map((kind) => releases.filter((r) => r.kind === kind).map((r) => r.time)) : [];
  if (simple && !known) return () => (i) => a[i] / candles[i].close;

  const sums = [0];
  candles.forEach((c, i) => sums.push(sums[i] + (i ? Math.log(c.close / candles[i - 1].close) ** 2 : 0)));
  /** Log of the typical move per candle between two candles. */
  const size = (after: number, to: number) => 0.5 * Math.log(Math.max(0, sums[to + 1] - sums[after + 1]) / (to - after) + 1e-12);
  const logAtr = candles.map((c, i) => Math.log(a[i] / c.close + 1e-9));
  const recent = candles.map((_, i) => {
    if (i < VOLATILITY_WARMUP) return [];
    return simple ? [1] : [1, logAtr[i], ...[6, 24, 96, 480].map((n) => size(i - n, i))];
  });
  /** First release of each kind at or after the close of candle i. */
  const next = times.map((list) => {
    let j = 0;
    return candles.map((c) => {
      while (j < list.length && list[j] <= c.closeTime) j++;
      return list[j] ?? Infinity;
    });
  });

  return (h, until) => {
    const row = (i: number) => {
      const close = candles[i].closeTime + 1;
      const x = [...recent[i], ...next.map((list) => (list[i] < close + h * step ? 1 : 0))];
      if (simple) return x;
      const middle = close + (h * step) / 2;
      const hour = ((middle % DAY) / DAY) * 2 * Math.PI;
      const weekday = new Date(middle).getUTCDay();
      const weekend = weekday === 0 || weekday === 6 ? 1 : 0;
      x.push(Math.sin(hour), Math.cos(hour), Math.sin(2 * hour), Math.cos(2 * hour), weekend);
      return x;
    };
    const base = (i: number) => (simple ? logAtr[i] : 0);
    const k = row(VOLATILITY_WARMUP).length;
    const A = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? 1 : 0)));
    const b = new Array<number>(k).fill(0);
    for (let i = VOLATILITY_WARMUP; i + h <= until; i++) {
      const x = row(i);
      const y = size(i, i + h) - base(i);
      for (let u = 0; u < k; u++) {
        b[u] += x[u] * y;
        for (let v = 0; v < k; v++) A[u][v] += x[u] * x[v];
      }
    }
    const w = solve(A, b);
    return (i) => Math.exp(base(i) + row(i).reduce((s, v, j) => s + v * w[j], 0));
  };
}

/** The volatility used for price ranges. */
export const rangeVolatility = (candles: Candle[]) =>
  volatility(candles, RELEASES, candles[0].closeTime + 1 - candles[0].time === LEARN.atrRanges);
