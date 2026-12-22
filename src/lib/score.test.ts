import { describe, expect, it } from "vitest";
import { SCORE_WEIGHTS } from "@/config/analysis";
import {
  combine,
  crowdReading,
  directionOf,
  invalidation,
  momentumAt,
  openInterestReading,
  prepare,
  trendAt,
  volumeAt,
} from "./score";
import { fromCloses } from "./testing";

const up = Array.from({ length: 260 }, (_, i) => 100 * 1.002 ** i);
const down = Array.from({ length: 260 }, (_, i) => 100 * 0.998 ** i);
const r = (value: number) => ({ value, reason: "x" });

describe("score", () => {
  it("weights sum to 100", () => expect(Object.values(SCORE_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100));

  it("trend", () => {
    expect(trendAt(prepare(fromCloses(up)), 259)?.value).toBe(1);
    expect(trendAt(prepare(fromCloses(down)), 259)?.value).toBe(-1);
    expect(trendAt(prepare(fromCloses(up.slice(0, 40))), 39)).toBeNull();
    expect(trendAt(prepare(fromCloses(up.slice(0, 100))), 99)?.reason).toContain("EMA 200");
    expect(trendAt(prepare([]), -1)).toBeNull();
  });

  it("readings never look ahead", () => {
    const zigzag = up.map((v, i) => v * (1 + 0.01 * Math.sin(i / 5)));
    const full = prepare(fromCloses(zigzag));
    const cut = prepare(fromCloses(zigzag.slice(0, 221)));
    for (const f of [trendAt, momentumAt, volumeAt]) expect(f(full, 220)).toEqual(f(cut, 220));
  });

  it("volume follows the move only when volume is present", () => {
    const c = fromCloses(up.slice(0, 40));
    expect(volumeAt(prepare(c), 39)!.value).toBeCloseTo(0.2 / 0.7);
    const loud = c.map((x, i) => (i > 36 ? { ...x, volume: 300 } : x));
    expect(volumeAt(prepare(loud), 39)!.value).toBe(1);
    const quiet = c.map((x, i) => (i > 36 ? { ...x, volume: 50 } : x));
    expect(volumeAt(prepare(quiet), 39)!.value).toBe(0);
  });

  it("open interest vs price", () => {
    const oi = (end: number) =>
      Array.from({ length: 9 }, (_, i) => ({ time: (i + 12) * 900_000, value: 100 + ((end - 100) * i) / 8 }));
    const rising = fromCloses(up.slice(0, 20));
    const falling = fromCloses(down.slice(0, 20));
    expect(openInterestReading(rising, oi(105))!.value).toBe(1);
    expect(openInterestReading(falling, oi(105))!.value).toBe(-1);
    expect(openInterestReading(rising, oi(95))!.value).toBe(0.3);
    expect(openInterestReading(falling, oi(95))!.value).toBe(-0.3);
    expect(openInterestReading(rising, oi(100.1))!.value).toBe(0);
    expect(openInterestReading(rising, null)).toBeNull();
    // A snapshot from long ago must not be used as current.
    expect(
      openInterestReading(
        rising,
        oi(105).map((p) => ({ ...p, time: p.time - 5 * 900_000 })),
      ),
    ).toBeNull();
  });

  it("crowd is contrarian and only at extremes", () => {
    const calm = Array.from({ length: 50 }, (_, i) => 2 + (i % 2) * 0.1);
    expect(crowdReading({ funding8h: 0.0001, ratios: calm })!.value).toBe(0);
    expect(crowdReading({ funding8h: 0.001, ratios: [...calm, 4] })!.value).toBe(-1);
    expect(crowdReading({ funding8h: -0.001, ratios: [...calm, 1] })!.value).toBe(1);
    expect(crowdReading({ funding8h: null, ratios: null })).toBeNull();
  });

  it("reaches +100 and -100, and redistributes missing weight", () => {
    const all = (v: number) =>
      combine({ trend: r(v), momentum: r(v), higherTrend: r(v), volume: r(v), openInterest: r(v), crowd: r(v) })!;
    expect(all(1).total).toBe(100);
    expect(all(-1).total).toBe(-100);
    const s = combine({ trend: r(1), momentum: r(0), higherTrend: r(1), volume: r(0), openInterest: null, crowd: null })!;
    expect(s.missing).toEqual(["openInterest", "crowd"]);
    expect(s.components.reduce((a, c) => a + c.weight, 0)).toBeCloseTo(100);
    expect(s.total).toBe(63); // (30 + 20) / 80
    expect(combine({})).toBeNull();
  });

  it("labels at the thresholds", () => {
    expect([30, 29, -29, -30].map(directionOf)).toEqual(["long", "neutral", "neutral", "short"]);
  });

  it("invalidation uses the nearest zone against the lean", () => {
    const z = (low: number, high: number) => ({ low, high, mid: (low + high) / 2, touches: 1, lastTouch: 0 });
    const levels = { supports: [z(80, 81), z(90, 91)], resistances: [z(120, 121), z(110, 111)] };
    expect(invalidation("long", levels, 100)).toEqual({ below: 90, above: undefined });
    expect(invalidation("short", levels, 100)).toEqual({ below: undefined, above: 111 });
    expect(invalidation("neutral", levels, 100)).toEqual({ below: 90, above: 111 });
  });
});
