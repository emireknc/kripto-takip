// Price ranges from the site's own code, so the shadow model competes with what visitors really see.
// Usage: tsx lab/champion.ts <candles.json> <out.json> <first day, ms> <last day, ms>
import { readFileSync, writeFileSync } from "node:fs";
import { LEARN } from "@/config/analysis";
import { rangeFrom } from "@/lib/learn";
import { RELEASES } from "@/lib/releases";
import type { Candle } from "@/lib/types";
import { rangeVolatility } from "@/lib/volatility";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const [input, output, first, last] = process.argv.slice(2);
const all = (JSON.parse(readFileSync(input, "utf8")) as number[][]).map(
  ([time, open, high, low, close, volume]): Candle => ({ time, open, high, low, close, volume, closeTime: time + HOUR - 1 }),
);
const index = new Map(all.map((c, i) => [c.time, i]));

/** [close time of the candle, horizon, low, high] */
const rows: number[][] = [];
for (let day = +first; day <= +last; day += DAY) {
  // The candle that closes as the day starts is the last one learned from.
  const until = index.get(day - HOUR);
  if (until === undefined || until + 1 < LEARN.candles) throw new Error(`Not enough candles before ${new Date(day).toISOString()}`);
  const from = until + 1 - LEARN.candles;
  const candles = all.slice(from, until + 24);
  const learnSize = rangeVolatility(candles);
  for (const h of LEARN.horizons) {
    const range = rangeFrom(candles, h, until - from, learnSize);
    for (let i = until - from; i < candles.length; i++) {
      const { low, high } = range(i);
      rows.push([candles[i].closeTime + 1, h, low, high]);
    }
  }
}
writeFileSync(output, JSON.stringify({ horizons: LEARN.horizons, releases: RELEASES, rows }));
