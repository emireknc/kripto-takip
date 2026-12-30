import { describe, expect, it } from "vitest";
import { calculateRisk, liquidationPrice, liquidationZones } from "./liquidation";
import { fromCloses } from "./testing";

describe("liquidation price", () => {
  it("satisfies margin balance = maintenance margin", () => {
    for (const side of ["long", "short"] as const) {
      const p = liquidationPrice(side, 100, 20, 0.005);
      const pnl = (side === "long" ? 1 : -1) * (p - 100);
      expect(100 / 20 + pnl).toBeCloseTo(p * 0.005, 10);
    }
  });
  it("known values", () => {
    expect(liquidationPrice("long", 100, 10, 0.005)).toBeCloseTo(90.4523, 3);
    expect(liquidationPrice("short", 100, 10, 0.005)).toBeCloseTo(109.4527, 3);
    expect(liquidationPrice("long", 100, 1, 0.005)).toBe(0);
  });
});

describe("estimated zones", () => {
  const flat = fromCloses([100, 100, 100, 100]);
  const oi = (v: number[]) => v.map((value, i) => ({ time: i * 900_000, value }));
  const total = (b: { long: number; short: number }[], k: "long" | "short") => b.reduce((a, x) => a + x[k], 0);

  it("creates both sides from rising open interest only", () => {
    const bins = liquidationZones(flat, oi([1000, 1010, 1010, 1000, 1000]), 100);
    expect(total(bins, "long")).toBeCloseTo(1000);
    expect(total(bins, "short")).toBeCloseTo(1000);
    expect(bins.filter((b) => b.long > 0).every((b) => b.low < 100)).toBe(true);
    expect(liquidationZones(flat, oi([1000, 990, 980, 970, 960]), 100)).toEqual([]);
  });

  it("removes zones that later price crossed", () => {
    // A dip to 97 clears the 100x and 50x longs, not 25x and 10x.
    const dipped = flat.map((c, i) => (i === 2 ? { ...c, low: 97 } : c));
    const bins = liquidationZones(dipped, oi([1000, 1010, 1010, 1010, 1010]), 100);
    expect(total(bins, "long")).toBeCloseTo(600);
    expect(total(bins, "short")).toBeCloseTo(1000);
  });

  it("removes zones crossed by the live range on either side", () => {
    const bins = liquidationZones(flat, oi([1000, 1010, 1010, 1010, 1010]), 100, [97, 103]);
    expect(total(bins, "long")).toBeCloseTo(600);
    expect(total(bins, "short")).toBeCloseTo(600);
  });

  it("removes zones crossed by the live price", () => {
    const bins = liquidationZones(flat, oi([1000, 1010, 1010, 1010, 1010]), 103);
    expect(total(bins, "short")).toBeCloseTo(600);
  });
});

describe("risk calculator", () => {
  const base = { side: "long" as const, entry: 100, leverage: 10, margin: 50, stop: 95, mmr: 0.005, fee: 0.0005 };

  it("loss at stop includes both fees", () => {
    const r = calculateRisk(base)!;
    expect(r.size).toBe(500);
    expect(r.quantity).toBe(5);
    expect(r.fees).toBeCloseTo(0.4875);
    expect(r.stopLoss).toBeCloseTo(25.4875);
    expect(r.liquidationDistance).toBeCloseTo(0.0955, 3);
    expect(r.stopBeyondLiquidation).toBe(false);
  });

  it("warns when the stop is past liquidation, on both sides", () => {
    expect(calculateRisk({ ...base, stop: 90 })!.stopBeyondLiquidation).toBe(true);
    expect(calculateRisk({ ...base, side: "short", stop: 110 })!.stopBeyondLiquidation).toBe(true);
    expect(calculateRisk({ ...base, side: "short", stop: 105 })!.stopBeyondLiquidation).toBe(false);
  });

  it("flags a stop on the profit side and impossible leverage", () => {
    expect(calculateRisk({ ...base, stop: 105 })!.stopOnWrongSide).toBe(true);
    expect(calculateRisk({ ...base, leverage: 100, mmr: 0.015 })!.impossible).toBe(true);
  });

  it("rejects invalid input and allows no stop", () => {
    expect(calculateRisk({ ...base, entry: 0 })).toBeNull();
    expect(calculateRisk({ ...base, margin: NaN })).toBeNull();
    expect(calculateRisk({ ...base, stop: null })!.stopLoss).toBeNull();
  });
});

describe("gain at the target", () => {
  const base = { side: "long" as const, entry: 100, leverage: 10, margin: 50, stop: 95, mmr: 0.005, fee: 0.0005 };

  it("takes off both fees and says how often such a trade must win", () => {
    const r = calculateRisk({ ...base, target: 110 })!;
    expect(r.profit).toBeCloseTo(50 - 0.25 - 0.275);
    expect(r.breakEven).toBeCloseTo(25.4875 / (25.4875 + 49.475));
    expect(calculateRisk({ ...base, side: "short", stop: 105, target: 90 })!.profit).toBeCloseTo(50 - 0.25 - 0.225);
  });

  it("says nothing without a target, or with one on the wrong side", () => {
    expect(calculateRisk(base)).toMatchObject({ profit: null, breakEven: null });
    expect(calculateRisk({ ...base, target: 90 })).toMatchObject({ profit: null, breakEven: null });
    // The fees eat up a target this near.
    expect(calculateRisk({ ...base, target: 100.05 })!.breakEven).toBeNull();
  });
});
