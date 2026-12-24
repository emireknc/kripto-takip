import { expect, it } from "vitest";
import { fromCloses } from "./testing";
import { volatility, VOLATILITY_WARMUP } from "./volatility";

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

it("keeps the ATR on short timeframes", () => {
  const c = fromCloses(Array(600).fill(100), 900_000, 0, 1);
  expect(volatility(c)(4, 550)(599)).toBeCloseTo(0.02);
});

it("does not use candles after `until`", () => {
  const c = lively(2000);
  const changed = c.map((x, i) => (i > 1500 ? { ...x, close: x.close * (1 + (i % 7) / 10) } : x));
  expect(volatility(changed)(8, 1500)(1500)).toBeCloseTo(volatility(c)(8, 1500)(1500), 10);
  expect(volatility(c)(8, 1500)(VOLATILITY_WARMUP)).toBeGreaterThan(0);
});
