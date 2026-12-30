import { SCAN } from "@/config/analysis";
import { atr } from "./indicators";
import type { Levels, Zone } from "./levels";
import type { Candle, Direction, Side } from "./types";

export interface Spot {
  id: string;
  /** Support means a possible long, resistance a possible short. */
  side: Side;
  zone: Zone;
  /** The direction score points the same way. */
  agrees: boolean;
  /** Not there yet, but the last candles moved towards it. */
  coming?: boolean;
}

/** What a visitor can ask to be shown; the extension uses the same names. */
export const WANTS = ["toSupport", "toResistance", "support", "resistance"] as const;
export type Want = (typeof WANTS)[number];

export const wantOf = ({ side, coming }: Spot): Want =>
  side === "long" ? (coming ? "toSupport" : "support") : coming ? "toResistance" : "resistance";

/** The often-touched level the price stands at, or null when there is none or one on both sides. */
export function atLevel(
  id: string,
  { candles, levels, price, direction }: { candles: Candle[]; levels: Levels; price: number; direction: Direction },
): Spot | null {
  const reach = (atr(candles).at(-1) ?? NaN) * SCAN.reachAtr;
  const find = (zones: Zone[], gap: (z: Zone) => number) =>
    zones.filter((z) => z.touches >= SCAN.minTouches && gap(z) <= reach).sort((a, b) => b.touches - a.touches)[0];
  const support = find(levels.supports, (z) => price - z.high);
  const resistance = find(levels.resistances, (z) => z.low - price);
  if (!support === !resistance) return null;
  const side = support ? "long" : "short";
  return { id, side, zone: support ?? resistance, agrees: direction === side };
}

/** The often-touched level the price is closing in on: near, and nearer than a few candles ago. */
export function nearLevel(
  id: string,
  { candles, levels, price, direction }: { candles: Candle[]; levels: Levels; price: number; direction: Direction },
): Spot | null {
  const size = atr(candles).at(-1) ?? NaN;
  const before = candles.at(-1 - SCAN.lookback)?.close ?? NaN;
  const near = (gap: number) => gap > size * SCAN.reachAtr && gap <= size * SCAN.nearAtr;
  const find = (zones: Zone[], gap: (z: Zone) => number) =>
    zones.filter((z) => z.touches >= SCAN.minTouches && near(gap(z))).sort((a, b) => gap(a) - gap(b))[0];
  const zone =
    price < before ? find(levels.supports, (z) => price - z.high) : price > before ? find(levels.resistances, (z) => z.low - price) : undefined;
  if (!zone) return null;
  const side = price < before ? "long" : "short";
  return { id, side, zone, agrees: direction === side, coming: true };
}

/** Coins at a level first, then those the direction score agrees with, then the most touched. */
export const rankSpots = (spots: Spot[]) =>
  [...spots].sort((a, b) => +!!a.coming - +!!b.coming || +b.agrees - +a.agrees || b.zone.touches - a.zone.touches);
