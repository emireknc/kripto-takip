import { say } from "./lang";
import { fundingHours, loadClosedKlines, loadFunding, loadLongShortRatio, loadOpenInterest } from "./binance/api";
import { findLevels, type Levels } from "./levels";
import {
  combine,
  crowdReading,
  invalidation,
  momentumAt,
  openInterestReading,
  prepare,
  trendAt,
  volumeAt,
  type Score,
} from "./score";
import { HIGHER, type Candle, type Coin, type OiPoint, type Timeframe } from "./types";

export type AnalysisTimeframe = Exclude<Timeframe, "1m">;

export interface Analysis {
  tf: AnalysisTimeframe;
  /** Close time of the last candle used. */
  asOf: number;
  price: number;
  score: Score;
  levels: Levels;
  invalidation: { below?: number; above?: number };
  candles: Candle[];
  oi: OiPoint[] | null;
}

const optional = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

export async function loadAnalysis(coin: Coin, tf: AnalysisTimeframe): Promise<Analysis> {
  const futures = coin.market === "futures";
  const none = Promise.resolve(null);
  const [candles, higher, oi, ratios, funding, hours] = await Promise.all([
    loadClosedKlines(coin, tf, 499),
    optional(loadClosedKlines(coin, HIGHER[tf], 499)),
    futures ? optional(loadOpenInterest(coin.id, tf)) : none,
    futures ? optional(loadLongShortRatio(coin.id, tf)) : none,
    futures ? optional(loadFunding(coin.id)) : none,
    futures ? optional(fundingHours(coin.id)) : none,
  ]);
  const s = prepare(candles);
  const i = candles.length - 1;
  const h = prepare(higher ?? []);
  const score = combine({
    trend: trendAt(s, i),
    momentum: momentumAt(s, i),
    higherTrend: trendAt(h, h.candles.length - 1),
    volume: volumeAt(s, i),
    openInterest: openInterestReading(candles, oi),
    crowd: crowdReading({ funding8h: funding && hours ? (funding.rate * 8) / hours : null, ratios }),
  });
  if (!score || i < 0) throw new Error(say("Analiz için yeterli mum verisi yok.", "Not enough candles for the analysis."));
  const levels = findLevels(candles);
  const price = candles[i].close;
  return {
    tf,
    asOf: candles[i].closeTime,
    price,
    score,
    levels,
    invalidation: invalidation(score.direction, levels, price),
    candles,
    oi,
  };
}
