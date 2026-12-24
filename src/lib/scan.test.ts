import { expect, it } from "vitest";
import { atLevel, rankSpots } from "./scan";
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
it("puts agreeing coins first", () => {
  const [a, b] = [at([], [zone(100.5, 9)])!, at([zone(99.5)], [])!];
  expect(rankSpots([a, b])).toEqual([b, a]);
});
