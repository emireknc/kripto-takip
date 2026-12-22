import { LEVELS } from "@/config/analysis";
import { atr } from "./indicators";
import type { Candle } from "./types";

export interface Zone {
  low: number;
  high: number;
  mid: number;
  touches: number;
  lastTouch: number;
}

export interface Levels {
  /** Strongest first. */
  supports: Zone[];
  resistances: Zone[];
}

export function swingPoints(candles: Candle[], width = LEVELS.swingWidth) {
  const points: { price: number; time: number }[] = [];
  for (let i = width; i < candles.length - width; i++) {
    let isHigh = true;
    let isLow = true;
    for (let j = 1; j <= width; j++) {
      // Ties count on one side only, so a flat top yields a single swing.
      if (candles[i].high <= candles[i - j].high || candles[i].high < candles[i + j].high) isHigh = false;
      if (candles[i].low >= candles[i - j].low || candles[i].low > candles[i + j].low) isLow = false;
    }
    if (isHigh) points.push({ price: candles[i].high, time: candles[i].time });
    if (isLow) points.push({ price: candles[i].low, time: candles[i].time });
  }
  return points;
}

/** Swing highs and lows merged into zones no taller than ATR * mergeAtr. */
export function findZones(candles: Candle[]): Zone[] {
  const range = atr(candles).at(-1);
  if (!range || Number.isNaN(range)) return [];
  const points = swingPoints(candles).sort((a, b) => a.price - b.price);
  const zones: Zone[] = [];
  let group: typeof points = [];
  const flush = () => {
    if (!group.length) return;
    zones.push({
      low: group[0].price,
      high: group[group.length - 1].price,
      mid: group.reduce((s, p) => s + p.price, 0) / group.length,
      touches: group.length,
      lastTouch: Math.max(...group.map((p) => p.time)),
    });
    group = [];
  };
  for (const p of points) {
    if (group.length && p.price - group[0].price > range * LEVELS.mergeAtr) flush();
    group.push(p);
  }
  flush();
  return zones;
}

export function findLevels(candles: Candle[]): Levels {
  const price = candles.at(-1)?.close;
  if (price === undefined) return { supports: [], resistances: [] };
  const strongest = (zones: Zone[]) =>
    zones.sort((a, b) => b.touches - a.touches || b.lastTouch - a.lastTouch).slice(0, LEVELS.perSide);
  const zones = findZones(candles);
  return {
    supports: strongest(zones.filter((z) => z.mid < price)),
    resistances: strongest(zones.filter((z) => z.mid > price)),
  };
}
