import { FORECAST } from "@/config/analysis";
import { atr } from "./indicators";
import type { Candle } from "./types";
import { rangeVolatility, VOLATILITY_WARMUP } from "./volatility";

/** What followed the moments in the coin's past that looked most like now. */
export interface Forecast {
  /** Open time of the last closed candle; the paths start at its close. */
  time: number;
  price: number;
  /** Middle (median) path of the similar moments that rose or fell; null when there were none. */
  up: number[] | null;
  down: number[] | null;
  /** How many of the similar moments rose. */
  rose: number;
  matches: number;
  /** Range that should hold `FORECAST.coverage` of the time, per candle ahead. */
  low: number[];
  high: number[];
  exam: ForecastExam;
}

export interface ForecastExam {
  days: number;
  /** Forecasts whose final price ended inside the range. */
  inside: number;
  /** Forecasts that leaned to the side the price really went. */
  direction: number;
  /** True only when the direction result is unlikely to be luck. */
  proven: boolean;
}

/** One extreme moment should not bend the whole path, as it would with an average. */
const median = (l: number[]) => {
  const s = [...l].sort((x, y) => x - y);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
};

const FIRST = FORECAST.look + 20;

const edge = (values: number[]) => {
  const s = Float64Array.from(values).sort();
  const tail = (1 - FORECAST.coverage) / 2;
  return [s[Math.round(tail * (s.length - 1))], s[Math.round((1 - tail) * (s.length - 1))]];
};

/** Starts of the most similar stretches whose outcome was already known at `cut`. */
export function similar(closes: Float64Array, a: Float64Array, cut: number): number[] {
  const { look, matches, horizon } = FORECAST;
  const now = Float64Array.from({ length: look }, (_, j) => (closes[cut - look + 1 + j] - closes[cut]) / a[cut]);
  const found: { i: number; d: number }[] = [];
  for (let i = FIRST; i + horizon <= cut; i++) {
    let d = 0;
    for (let j = 0; j < look; j++) d += ((closes[i - look + 1 + j] - closes[i]) / a[i] - now[j]) ** 2;
    found.push({ i, d });
  }
  found.sort((x, y) => x.d - y.d);
  const picked: number[] = [];
  for (const { i } of found) {
    // Neighbouring candles are the same moment, not a second one.
    if (picked.every((p) => Math.abs(p - i) > horizon)) picked.push(i);
    if (picked.length === matches) break;
  }
  return picked;
}

/** `candles` must be closed. Null when there is too little history. */
export function forecast(candles: Candle[]): Forecast | null {
  const { horizon, exams } = FORECAST;
  const last = candles.length - 1;
  if (candles.length < 1000) return null;
  const closes = Float64Array.from(candles, (c) => c.close);
  const a = Float64Array.from(atr(candles));
  if (a.subarray(FIRST - FORECAST.look).some((v) => !(v > 0))) return null;
  const move = (i: number, h: number) => (closes[i + h] - closes[i]) / a[i];
  const learnSize = rangeVolatility(candles);
  /** Price range `h` candles after `cut`, learned only from what was known then. */
  const range = (h: number, cut: number) => {
    const size = learnSize(h, cut);
    const list: number[] = [];
    for (let i = VOLATILITY_WARMUP; i + h <= cut; i++) list.push((closes[i + h] / closes[i] - 1) / size(i));
    return edge(list).map((v) => closes[cut] * (1 + v * size(cut)));
  };
  const mean = (l: number[]) => l.reduce((s, v) => s + v, 0) / l.length;

  let days = 0;
  let inside = 0;
  let direction = 0;
  // Each past forecast sees only candles up to its own moment.
  for (let cut = last - horizon; days < exams && cut > 1000; cut -= horizon) {
    const real = move(cut, horizon);
    const [low, high] = range(horizon, cut);
    const lean = mean(similar(closes, a, cut).map((i) => move(i, horizon)));
    days++;
    if (closes[cut + horizon] >= low && closes[cut + horizon] <= high) inside++;
    if (lean > 0 === real > 0) direction++;
  }

  const price = closes[last];
  const ahead = Array.from({ length: horizon }, (_, i) => i + 1);
  const picked = similar(closes, a, last);
  const rising = picked.filter((i) => move(i, horizon) > 0);
  const falling = picked.filter((i) => move(i, horizon) <= 0);
  const path = (list: number[]) => (list.length ? ahead.map((h) => price + a[last] * median(list.map((i) => move(i, h)))) : null);
  const edges = ahead.map((h) => range(h, last));
  return {
    time: candles[last].time,
    price,
    up: path(rising),
    down: path(falling),
    rose: rising.length,
    matches: picked.length,
    low: edges.map(([v]) => v),
    high: edges.map(([, v]) => v),
    exam: { days, inside, direction, proven: direction / days - 1.96 * Math.sqrt(0.25 / days) > 0.5 },
  };
}
