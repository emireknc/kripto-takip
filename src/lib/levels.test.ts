import { describe, expect, it } from "vitest";
import { findLevels, findZones, swingPoints } from "./levels";
import { fromCloses } from "./testing";

const wave = (cycles: number) => {
  const one = [100, 102, 104, 106, 108, 110, 108, 106, 104, 102];
  return fromCloses([...Array.from({ length: cycles }, () => one).flat(), 100, 102, 104, 105]);
};

describe("support and resistance", () => {
  it("finds swing highs and lows", () => {
    const prices = new Set(swingPoints(wave(3)).map((p) => p.price));
    expect(prices).toEqual(new Set([100, 110]));
  });

  it("counts a flat top once", () => {
    const c = fromCloses([1, 2, 3, 4, 4, 3, 2, 1, 0.5]);
    expect(swingPoints(c).filter((p) => p.price === 4)).toHaveLength(1);
  });

  it("splits by price and ranks by touches", () => {
    const { supports, resistances } = findLevels(wave(5));
    expect(resistances[0].mid).toBeCloseTo(110);
    expect(resistances[0].touches).toBe(5);
    expect(supports[0].mid).toBeCloseTo(100);
    expect(supports.length).toBeLessThanOrEqual(3);
  });

  it("merges nearby swings and keeps distant ones apart", () => {
    const c = fromCloses([
      100, 105, 110, 115, 120, 115, 110, 105, 100, 105, 110, 115, 120.5, 115, 110, 105, 100, 107, 114, 121, 128, 135, 128, 121,
      114, 107, 104,
    ]);
    const highs = findZones(c).filter((z) => z.mid > 110);
    expect(highs.map((z) => z.touches)).toEqual([2, 1]);
    expect(highs[0].low).toBe(120);
    expect(highs[0].high).toBe(120.5);
  });

  it("handles too little data", () => expect(findLevels(fromCloses([1, 2]))).toEqual({ supports: [], resistances: [] }));
});
