import { expect, it } from "vitest";
import { FORECAST } from "@/config/analysis";
import { forecast, similar } from "./forecast";
import { atr } from "./indicators";
import { fromCloses } from "./testing";

function walk(n: number): number[] {
  let seed = 11;
  let p = 5000;
  return Array.from({ length: n }, () => (p += ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 8));
}

it("only compares with moments whose outcome was already known", () => {
  const c = fromCloses(walk(1500), 900_000, 0, 1);
  const closes = Float64Array.from(c, (x) => x.close);
  const a = Float64Array.from(atr(c));
  const picked = similar(closes, a, 1000);
  expect(picked).toHaveLength(FORECAST.matches);
  expect(Math.max(...picked) + FORECAST.horizon).toBeLessThanOrEqual(1000);
  const later = closes.slice();
  later.fill(1, 1001);
  expect(similar(later, a, 1000)).toEqual(picked);
});

it("does not claim to know the direction of a random walk, but gets the range about right", () => {
  const f = forecast(fromCloses(walk(5000), 900_000, 0, 1))!;
  expect(f.exam.proven).toBe(false);
  expect(Math.abs(f.exam.inside / f.exam.days - 0.8)).toBeLessThan(0.15);
  expect(f.exam.days).toBe(FORECAST.exams);
  if (f.up) expect(f.up.at(-1)).toBeGreaterThan(f.price);
  if (f.down) expect(f.down.at(-1)).toBeLessThanOrEqual(f.price);
});

it("recognises a pattern that really repeats", () => {
  const wave = Array.from({ length: 4000 }, (_, i) => 1000 + 50 * Math.sin((i * 2 * Math.PI) / 77));
  const f = forecast(fromCloses(wave, 900_000, 0, 1))!;
  expect(f.exam.proven).toBe(true);
  expect(f.rose === 0 || f.rose === f.matches).toBe(true);
});

it("needs enough history", () => expect(forecast(fromCloses(walk(500), 900_000, 0, 1))).toBeNull());
