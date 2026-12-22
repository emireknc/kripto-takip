import { describe, expect, it } from "vitest";
import { atr, bollinger, ema, macd, rsi, sma, vwap } from "./indicators";
import { fromCloses } from "./testing";

describe("indicators", () => {
  it("sma", () => expect(sma([1, 2, 3, 4], 2)).toEqual([NaN, 1.5, 2.5, 3.5]));

  it("ema is seeded with the sma", () => {
    // k = 0.5: seed 2, then 4*.5+2*.5=3, 5*.5+3*.5=4
    expect(ema([1, 2, 3, 4, 5], 3)).toEqual([NaN, NaN, 2, 3, 4]);
    expect(ema([1, 2], 3)).toEqual([NaN, NaN]);
  });

  it("rsi matches the published Wilder worksheet", () => {
    // StockCharts RSI example, 14 periods: first values 70.46, 66.25, 66.48, 69.35
    const c = [
      44.3389, 44.0902, 44.1497, 43.6124, 44.3278, 44.8264, 45.0955, 45.4245, 45.8433, 46.0826, 45.8931, 46.0328, 45.614, 46.282,
      46.282, 46.0028, 46.0328, 46.4116,
    ];
    const r = rsi(c, 14);
    expect(r[13]).toBeNaN();
    expect(r[14]).toBeCloseTo(70.46, 0);
    expect(r[15]).toBeCloseTo(66.25, 0);
    expect(r[17]).toBeCloseTo(69.35, 0);
  });

  it("rsi extremes", () => {
    const up = Array.from({ length: 20 }, (_, i) => i + 1);
    expect(rsi(up).at(-1)).toBe(100);
    expect(rsi([...up].reverse()).at(-1)).toBe(0);
    expect(rsi(new Array(20).fill(5)).at(-1)).toBe(50);
  });

  it("macd is defined from slow+signal-1 and is positive in an accelerating uptrend", () => {
    const v = Array.from({ length: 60 }, (_, i) => 100 + i * i * 0.05);
    const m = macd(v);
    expect(m.histogram[32]).toBeNaN();
    expect(m.histogram[33]).not.toBeNaN();
    expect(m.line.at(-1)!).toBeGreaterThan(m.signal.at(-1)!);
  });

  it("bollinger bands use the population deviation", () => {
    const b = bollinger([2, 4, 4, 4, 5, 5, 7, 9], 8, 2);
    expect([b.middle[7], b.upper[7], b.lower[7]]).toEqual([5, 9, 1]);
    expect(b.upper[6]).toBeNaN();
  });

  it("vwap weighs by volume, restarts daily and skips a partial first day", () => {
    const H12 = 43_200_000;
    const c = [10, 20, 40].map((v, i) => ({
      time: (i + 1) * H12,
      closeTime: 0,
      open: v,
      high: v,
      low: v,
      close: v,
      volume: i + 1,
    }));
    expect(vwap(c)).toEqual([NaN, 20, (20 * 2 + 40 * 3) / 5]);
  });

  it("atr includes gaps", () => {
    const c = fromCloses(new Array(20).fill(100), 1, 0, 1);
    expect(atr(c).at(-1)).toBeCloseTo(2);
    const gap = [...c, { ...c[0], time: 20, open: 110, close: 110, high: 111, low: 109 }];
    expect(atr(gap).at(-1)).toBeCloseTo((2 * 13 + 11) / 14);
  });
});
