import { expect, it } from "vitest";
import { atLevel, nearLevel, rankSpots, wantOf } from "./scan";
import type { Zone } from "./levels";
import type { Candle } from "./types";

// Every candle is 2 tall, so ATR is 2 and the reach is 1.
const candles: Candle[] = Array.from({ length: 60 }, (_, i) => ({
  time: i,
  closeTime: i,
  open: 100,
  high: 101,
  low: 99,
  close: 100,
  volume: 1,
}));
const zone = (mid: number, touches = 4): Zone => ({ low: mid, high: mid, mid, touches, lastTouch: 0 });
const at = (supports: Zone[], resistances: Zone[]) =>
  atLevel("X", { candles, levels: { supports, resistances }, price: 100, direction: "long" });

it("finds a coin standing at support or resistance", () => {
  expect(at([zone(99.5)], [zone(110)])).toMatchObject({ side: "long", agrees: true });
  expect(at([zone(90)], [zone(100.5)])).toMatchObject({ side: "short", agrees: false });
});
it("skips weak and distant levels, and a price squeezed between two", () => {
  expect(at([zone(99.5, 2)], [])).toBeNull();
  expect(at([zone(98)], [])).toBeNull();
  expect(at([zone(99.5)], [zone(100.5)])).toBeNull();
});
it("finds a coin on its way to a level, but not one that leaves it", () => {
  // The price came from `before` to 100 in the last candles.
  const from = (before: number, supports: Zone[], resistances: Zone[]) =>
    nearLevel("X", {
      candles: candles.map((c, i) => (i < 57 ? { ...c, close: before } : c)),
      levels: { supports, resistances },
      price: 100,
      direction: "long",
    });
  expect(wantOf(from(100.5, [zone(98)], [])!)).toBe("toSupport");
  expect(wantOf(from(99.5, [], [zone(102)])!)).toBe("toResistance");
  expect(from(99.5, [zone(98)], [])).toBeNull();
  expect(from(100.5, [zone(95)], [])).toBeNull();
  expect(from(100.5, [zone(98, 2)], [])).toBeNull();
  // Already there: that is the other list.
  expect(from(100.5, [zone(99.5)], [])).toBeNull();
});
it("puts agreeing coins first", () => {
  const [a, b] = [at([], [zone(100.5, 9)])!, at([zone(99.5)], [])!];
  expect(rankSpots([a, b])).toEqual([b, a]);
});
