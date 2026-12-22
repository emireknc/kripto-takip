import { describe, expect, it } from "vitest";
import {
  CLICKS,
  duration,
  hits,
  indexToTime,
  moveCorner,
  positionPoints,
  shapes,
  timeToIndex,
  type Drawing,
  type Tool,
  type View,
} from "./drawings";
import { fromCloses } from "./testing";

const M15 = 900_000;
const candles = fromCloses([1, 2, 3, 4, 5], M15, 1_000 * M15);
// 10 px per candle, 1 px per price unit, price 0 at y = 1000.
const view: View = { toXY: ({ t, p }) => ({ x: (t / M15) * 10, y: 1000 - p }), width: 800, height: 1000, decimals: 2, step: M15 };
const at = (i: number, p: number) => ({ t: i * M15, p });
const make = (tool: Tool, ...points: { t: number; p: number }[]): Drawing => ({
  id: "x",
  tool,
  points,
  color: "#6ea8fe",
  width: 2,
});
const labels = (d: Drawing) => shapes(d, view).flatMap((s) => (s.kind === "label" ? s.lines : []));

describe("time and candle index", () => {
  it("round-trips inside, before and after the loaded candles", () => {
    for (const i of [-7, 0, 1.5, 4, 12.25]) expect(timeToIndex(candles, M15, indexToTime(candles, M15, i))).toBeCloseTo(i);
  });
  it("keeps a point in place on a higher timeframe", () => {
    const hourly = fromCloses([1, 2, 3], 4 * M15, 1_000 * M15);
    expect(timeToIndex(hourly, 4 * M15, 1_006 * M15)).toBe(1.5);
  });
});

describe("shapes", () => {
  it("draws every tool once its points are placed", () => {
    for (const tool of Object.keys(CLICKS) as Tool[]) {
      const points = [at(10, 100), at(20, 200), at(30, 150)].slice(
        0,
        Math.max(CLICKS[tool], tool === "long" || tool === "short" || tool === "brush" ? 3 : 1),
      );
      expect(shapes(make(tool, ...points), view).length, tool).toBeGreaterThan(0);
    }
  });
  it("survives half-placed three-point tools and points outside the scale", () => {
    for (const tool of ["channel", "pitchfork", "fibext"] as const)
      expect(shapes(make(tool, at(1, 1), at(2, 2)), view)).toHaveLength(1);
    expect(shapes(make("trend", at(1, 1), at(2, 2)), { ...view, toXY: () => null })).toEqual([]);
  });
  it("fibonacci levels run from the second point back to the first", () => {
    const l = labels(make("fib", at(10, 100), at(20, 200)));
    expect(l).toContain("0  $200.00");
    expect(l).toContain("0.618  $138.20");
    expect(l).toContain("1  $100.00");
  });
  it("fibonacci extension projects the first move from the third point", () => {
    expect(labels(make("fibext", at(10, 100), at(20, 200), at(30, 150)))).toContain("1.618  $311.80");
  });
  it("position boxes show risk to reward", () => {
    for (const tool of ["long", "short"] as const) {
      const l = labels(make(tool, ...positionPoints(tool, at(10, 100), M15))).join(" | ");
      expect(l).toContain("R/K 2.00");
      expect(l).toContain("(+2.00%)");
      expect(l).toContain("(-1.00%)");
    }
  });
  it("measures price, percent, candles and time", () => {
    expect(labels(make("measure", at(10, 100), at(20, 90)))).toEqual(["-$10.00 (-10.00%)", "10 mum, 2 sa 30 dk"]);
    expect(duration(0)).toBe("0 dk");
  });
});

describe("selecting and moving", () => {
  it("hits lines but not empty space or filled areas", () => {
    const trend = make("trend", at(10, 100), at(20, 100));
    expect(hits(trend, view, { x: 150, y: 903 }, 6)).toBe(true);
    expect(hits(trend, view, { x: 150, y: 920 }, 6)).toBe(false);
    expect(hits(trend, view, { x: 300, y: 900 }, 6)).toBe(false);
    expect(hits(make("ray", at(10, 100), at(20, 100)), view, { x: 700, y: 900 }, 6)).toBe(true);
    expect(hits(make("rect", at(10, 100), at(40, 300)), view, { x: 250, y: 800 }, 6)).toBe(false);
  });
  it("keeps target and stop on the same edge", () => {
    const d = make("long", ...positionPoints("long", at(10, 100), M15));
    const moved = moveCorner(d, 1, at(50, 130));
    expect(moved.points[1]).toEqual(at(50, 130));
    expect(moved.points[2]).toEqual({ t: 50 * M15, p: 99 });
  });
});
