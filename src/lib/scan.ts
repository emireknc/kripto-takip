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
}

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

/** Those the direction score agrees with first, then the most touched. */
export const rankSpots = (spots: Spot[]) =>
  [...spots].sort((a, b) => +b.agrees - +a.agrees || b.zone.touches - a.zone.touches);
