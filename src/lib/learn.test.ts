import { describe, expect, it } from "vitest";
import { features, fit, learn, outcome } from "./learn";
import { fromCloses } from "./testing";

/** Repeatable pseudo-random walk. */
function walk(n: number, pull = 0): number[] {
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  let p = 1000;
  return Array.from({ length: n }, () => (p += next() * 4 - pull * (p - 1000)));
}

it("only looks backwards", () => {
  const all = fromCloses(walk(600), 900_000, 0, 1);
  const cut = features(all.slice(0, 400)).rows;
  expect(cut[399]).toEqual(features(all).rows[399]);
  expect(cut[399]).not.toBeNull();
});

it("enters at the next open, prefers the stop and charges fees", () => {
  const c = fromCloses([100, 100, 100, ...Array(60).fill(100)], 900_000);
  c[2] = { ...c[2], high: 107, low: 95 };
  expect(outcome(c, 0, "long", 2, 0)).toEqual({ hit: false, r: -1, exit: 2 });
  c[2] = { ...c[2], low: 99 };
  expect(outcome(c, 0, "long", 2, 0)).toEqual({ hit: true, r: 1.5, exit: 2 });
  expect(outcome(c, 0, "long", 2)!.r).toBeCloseTo(1.5 - (0.0005 * 206) / 4);
  expect(outcome(c, 40, "long", 2)).toBeNull();
});

it("fits a clear rule", () => {
  const x = Array.from({ length: 200 }, (_, i) => [i / 100 - 1, (i % 7) - 3]);
  const p = fit(
    x,
    x.map((r) => r[0] > 0),
  );
  expect(p([0.8, 0])).toBeGreaterThan(0.85);
  expect(p([-0.8, 0])).toBeLessThan(0.15);
});

describe("learn", () => {
  it("needs enough history", () => expect(learn(fromCloses(walk(500), 900_000, 0, 1))).toBeNull());
  it("does not claim to predict a random walk, but gets its range about right", () => {
    const l = learn(fromCloses(walk(5000), 900_000, 0, 1))!;
    expect(l.plans.long.exam.proven || l.plans.short.exam.proven).toBe(false);
    for (const r of l.ranges) expect(Math.abs(r.held - 0.8)).toBeLessThan(0.12);
    expect(l.plans.long.target).toBeGreaterThan(l.plans.long.entry);
    expect(l.plans.short.stop).toBeGreaterThan(l.plans.short.entry);
  });
  it("gives worst moves for 1, 2 and 4 hours, from 15m candles only", () => {
    const { hold } = learn(fromCloses(walk(2000), 900_000, 0, 1))!;
    expect(hold.map((h) => h.hours)).toEqual([1, 2, 4]);
    const middle = hold.map((h) => h.adverse.long[500]);
    expect(middle[1]).toBeGreaterThan(middle[0]);
    expect(middle[2]).toBeGreaterThan(middle[1]);
    expect(learn(fromCloses(walk(2000), 3_600_000, 0, 1))!.hold).toEqual([]);
  });
});
