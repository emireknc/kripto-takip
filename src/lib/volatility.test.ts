import { expect, it } from "vitest";
import { fromCloses } from "./testing";
import { rangeVolatility, volatility, VOLATILITY_WARMUP } from "./volatility";

const HOUR = 3_600_000;

/** Twice as lively in the first half of every UTC day. */
function lively(n: number) {
  let seed = 5;
  let p = 1000;
  return fromCloses(
    Array.from({ length: n }, (_, i) => {
      seed = (seed * 16807) % 2147483647;
      return (p *= 1 + (seed / 2147483647 - 0.5) * (i % 24 < 12 ? 0.02 : 0.005));
    }),
    HOUR,
  );
}

it("learns which hours are livelier", () => {
  const c = lively(4000);
  const at = volatility(c)(4, 3500);
  const quiet = at(3600 + 12); // 3600 is midnight; the next four hours are quiet
  const wild = at(3600 + 24);
  expect(wild / quiet).toBeGreaterThan(2);
});

it("keeps the ATR for ranges on 15m only", () => {
  const flat = (step: number) => fromCloses(Array(600).fill(100), step, 0, 1);
  expect(rangeVolatility(flat(900_000))(4, 550)(599)).toBeCloseTo(0.02);
  // The closes never move, which only the learned version notices.
  expect(rangeVolatility(flat(300_000))(4, 550)(599)).toBeLessThan(0.001);
});

it.each([
  [900_000, true],
  [900_000, false],
  [HOUR, false],
])("expects more around a release than without one (%i, simple: %s)", (step, simple) => {
  let seed = 3;
  let p = 1000;
  const start = 100 * 86_400_000;
  // Every 300th candle, except the last ones, is a release that moves the price five times as much.
  const c = fromCloses(
    Array.from({ length: 3000 }, (_, i) => {
      seed = (seed * 16807) % 2147483647;
      return (p *= 1 + (seed / 2147483647 - 0.5) * (i % 300 === 0 ? 0.05 : 0.01));
    }),
    step,
    start,
  );
  const releases = Array.from({ length: 11 }, (_, i) => ({ kind: "cpi" as const, time: start + i * 300 * step }));
  const at = volatility(c, releases, simple)(1, 2950);
  // Candle 2999 closes exactly when the coming release at candle 3000 starts.
  expect(at(2999) / at(2998)).toBeGreaterThan(2);
  // Older history than the known releases: the calendar is left out.
  const without = volatility(c, releases.slice(2), simple)(1, 2950);
  expect(without(2999) / without(2998)).toBeLessThan(1.5);
});

it("does not use candles after `until`", () => {
  const c = lively(2000);
  const changed = c.map((x, i) => (i > 1500 ? { ...x, close: x.close * (1 + (i % 7) / 10) } : x));
  expect(volatility(changed)(8, 1500)(1500)).toBeCloseTo(volatility(c)(8, 1500)(1500), 10);
  expect(volatility(c)(8, 1500)(VOLATILITY_WARMUP)).toBeGreaterThan(0);
});
