import { expect, it } from "vitest";
import { fromCloses } from "./testing";
import { adverseMoves, touchChance } from "./touch";

const flat = () => fromCloses(Array(1504).fill(100), 900_000);

it("counts how often the price went that far against each side", () => {
  const c = flat();
  // Every tenth candle dips 2%, so a dip lies within the next four candles 40% of the time.
  for (let i = 0; i < c.length; i += 10) c[i] = { ...c[i], low: 98 };
  const { long, short } = adverseMoves(c, 4, () => 1);
  expect(touchChance(long, 0.015)).toBeCloseTo(0.4, 1);
  expect(touchChance(long, 0.03)).toBe(0);
  expect(touchChance(short, 0.015)).toBe(0);
});

it("stretches past moves when the market is livelier now", () => {
  const c = flat();
  for (let i = 0; i < c.length; i += 10) c[i] = { ...c[i], high: 102 };
  const { short } = adverseMoves(c, 4, (i) => (i === c.length - 1 ? 2 : 1));
  expect(touchChance(short, 0.03)).toBeCloseTo(0.4, 1);
  expect(touchChance(short, 0.05)).toBe(0);
});
