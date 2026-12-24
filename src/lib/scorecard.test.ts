import { expect, it } from "vitest";
import { learn } from "./learn";
import { combine, ENOUGH_LIVE, estimates, fresh, grade, settle, verdict, type Estimate } from "./scorecard";
import { fromCloses } from "./testing";
import { touchChance } from "./touch";

const STEP = 900_000;
const base: Estimate = {
  coinId: "XUSDT",
  base: "X",
  decimals: 2,
  tf: "15m",
  candles: 4,
  asOf: 10 * STEP,
  due: 14 * STEP,
  price: 100,
  low: 98,
  high: 102,
  leans: "long",
  stops: { long: { price: 97, chance: 0.3 }, short: { price: 103, chance: 0.2 } },
};

it("judges an estimate only by the candles of its own period", () => {
  // The crash before and the jump after the period must not count.
  const closes = Array(20).fill(100);
  closes[8] = 50;
  closes[13] = 101;
  closes[14] = 200;
  const c = fromCloses(closes, STEP);
  c[12] = { ...c[12], low: 96 };
  const done = settle(base, c)!;
  expect(done.result).toEqual({ price: 101, low: 96, high: 101 });
  expect(settle(base, c.slice(0, 13))).toBeNull();
  expect(grade([done, base])).toEqual({
    results: 1,
    days: 1,
    held: 1,
    stops: 2,
    touched: 1,
    expected: 0.5,
    calls: 1,
    right: 1,
  });
});

it("does not count the same move twice", () => {
  const at = (n: number, candles = 4) => ({ ...base, candles, asOf: n * STEP, due: (n + candles) * STEP });
  expect(fresh([base], [at(13), at(13, 16)])).toEqual([at(13, 16)]);
  expect(fresh([base], [at(14)])).toHaveLength(1);
  expect(fresh([base], [{ ...at(13), coinId: "YUSDT" }])).toHaveLength(1);
});

it("does not count a coin twice when the server follows it too", () => {
  const own = [base, { ...base, coinId: "YUSDT" }, { ...base, tf: "5m" as const }];
  expect(combine([{ ...base, asOf: 0 }], own)).toEqual([{ ...base, asOf: 0 }, own[1], own[2]]);
  expect(combine([], own)).toEqual(own);
});

it("waits for enough results from enough days", () => {
  const g = { ...grade([]), results: ENOUGH_LIVE.results, days: ENOUGH_LIVE.days };
  expect(verdict({ ...g, held: 78 })).toBe("good");
  expect(verdict({ ...g, held: 70 })).toBe("narrow");
  expect(verdict({ ...g, held: 90 })).toBe("wide");
  expect(verdict({ ...g, held: 78, days: 3 })).toBeNull();
});

it("writes down what the site shows", () => {
  let seed = 7;
  let p = 1000;
  const c = fromCloses(
    Array.from({ length: 3000 }, () => (p += ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 4)),
    STEP,
    0,
    1,
  );
  const l = learn(c)!;
  const list = estimates({ id: "XUSDT", base: "X", decimals: 2 }, "15m", l, touchChance);
  expect(list.map((e) => e.candles)).toEqual([4, 16, 48, 24]);
  expect(list[0]).toMatchObject({ asOf: l.asOf, due: l.asOf + 4 * STEP, low: l.ranges[0].low, price: c[2999].close });
  expect(list[0].stops!.long.chance).toBeLessThan(list[2].stops!.long.chance);
  expect(list[3].stops).toBeUndefined();
  expect(estimates({ id: "XUSDT", base: "X", decimals: 2 }, "4h", l, touchChance)[0].stops).toBeUndefined();
});
