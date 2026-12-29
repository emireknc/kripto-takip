import { HOLD, LEARN, TAKER_FEE } from "@/config/analysis";
import { forecast, type Forecast } from "./forecast";
import { atr, ema, macd, rsi, sma } from "./indicators";
import { adverseMoves } from "./touch";
import { INTERVAL_MS, type Candle, type Side } from "./types";
import { rangeVolatility, volatility, VOLATILITY_WARMUP } from "./volatility";

/**
 * Learns from a coin's own history. For every past candle it asks whether a
 * trade with a fixed target and stop would have worked, fits a small model to
 * the older part and checks it on the newer part, which it has never seen.
 */

export interface Exam {
  trades: number;
  winRate: number | null;
  /** Average result per trade in R (1 = the amount risked), after fees. */
  averageR: number | null;
  /** True only when the exam result is unlikely to be luck. */
  proven: boolean;
}

export interface Plan {
  side: Side;
  entry: number;
  target: number;
  stop: number;
  /** Learned probability that the target comes before the stop. */
  probability: number;
  /** Probability needed to break even after fees. */
  breakEven: number;
  exam: Exam;
}

export interface Range {
  candles: number;
  low: number;
  high: number;
  /** How often the price really ended inside such a range during the exam. */
  held: number;
  /** Calculated by the model of shadow.ts instead of the site's own method. */
  model?: boolean;
  /** Worst moves against each side on the way there; see touch.ts. */
  adverse: Record<Side, number[]>;
}

export interface Learned {
  asOf: number;
  from: number;
  examFrom: number;
  samples: number;
  plans: Record<Side, Plan>;
  ranges: Range[];
  /** Worst moves within the usual holding times; only learned from HOLD.tf candles. */
  hold: { hours: number; adverse: Record<Side, number[]> }[];
  forecast: Forecast | null;
}

const clip = (v: number, m = 5) => Math.max(-m, Math.min(m, v));

/** What the model sees at each candle close; only that candle and earlier ones. */
export function features(candles: Candle[]): { rows: (number[] | null)[]; atr: number[] } {
  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume);
  const a = atr(candles);
  const [e20, e50, e200] = [20, 50, 200].map((p) => ema(closes, p));
  const strength = rsi(closes);
  const { histogram } = macd(closes);
  const volumeMean = sma(volumes, 20);
  const atrMean = sma(
    a.map((v) => (Number.isNaN(v) ? 0 : v)),
    200,
  );
  const rows = candles.map((c, i) => {
    if (i < LEARN.warmup || !(a[i] > 0)) return null;
    let high = -Infinity;
    let low = Infinity;
    for (let j = i - 47; j <= i; j++) {
      high = Math.max(high, candles[j].high);
      low = Math.min(low, candles[j].low);
    }
    const row = [
      clip((c.close - e20[i]) / a[i]),
      clip((e20[i] - e50[i]) / a[i]),
      clip((e50[i] - e200[i]) / a[i], 10),
      (strength[i] - 50) / 20,
      clip(histogram[i] / a[i]),
      clip(Math.log((c.volume + 1e-9) / (volumeMean[i] + 1e-9)), 3),
      clip((c.close - closes[i - 3]) / a[i]),
      clip((c.close - closes[i - 12]) / a[i], 10),
      clip((c.close - closes[i - 48]) / a[i], 15),
      clip(Math.log(a[i] / atrMean[i]), 2),
      (c.close - low) / (high - low || 1) - 0.5,
    ];
    return row.every(Number.isFinite) ? row : null;
  });
  return { rows, atr: a };
}

export interface Outcome {
  hit: boolean;
  r: number;
  exit: number;
}

/** Enters at the next open. When one candle touches both, the stop counts. */
export function outcome(candles: Candle[], i: number, side: Side, a: number, fee = TAKER_FEE): Outcome | null {
  const end = i + LEARN.maxHold;
  if (end >= candles.length) return null;
  const dir = side === "long" ? 1 : -1;
  const entry = candles[i + 1].open;
  const risk = LEARN.stopAtr * a;
  const target = entry + dir * LEARN.targetAtr * a;
  const stop = entry - dir * risk;
  const net = (price: number) => (dir * (price - entry) - fee * (entry + price)) / risk;
  for (let j = i + 1; j <= end; j++) {
    const c = candles[j];
    if (dir > 0 ? c.low <= stop : c.high >= stop) {
      // A gap through the stop is filled at the worse open.
      const fill = dir > 0 ? Math.min(stop, c.open) : Math.max(stop, c.open);
      return { hit: false, r: net(fill), exit: j };
    }
    if (dir > 0 ? c.high >= target : c.low <= target) return { hit: true, r: net(target), exit: j };
  }
  return { hit: false, r: net(candles[end].close), exit: end };
}

/** Logistic regression with standardised inputs and an L2 penalty. */
export function fit(x: number[][], y: boolean[], steps = 200, rate = 0.5, l2 = 0.01): (row: number[]) => number {
  const n = x.length;
  const k = x[0].length;
  const mean = Array.from({ length: k }, (_, j) => x.reduce((s, r) => s + r[j], 0) / n);
  const dev = mean.map((m, j) => Math.sqrt(x.reduce((s, r) => s + (r[j] - m) ** 2, 0) / n) || 1);
  const z = x.map((r) => r.map((v, j) => (v - mean[j]) / dev[j]));
  const w = new Array<number>(k).fill(0);
  const base = Math.min(0.99, Math.max(0.01, y.filter(Boolean).length / n));
  let b = Math.log(base / (1 - base));
  for (let s = 0; s < steps; s++) {
    const g = new Array<number>(k).fill(0);
    let gb = 0;
    for (let i = 0; i < n; i++) {
      let t = b;
      for (let j = 0; j < k; j++) t += w[j] * z[i][j];
      const e = 1 / (1 + Math.exp(-t)) - (y[i] ? 1 : 0);
      gb += e;
      for (let j = 0; j < k; j++) g[j] += e * z[i][j];
    }
    b -= (rate * gb) / n;
    for (let j = 0; j < k; j++) w[j] -= rate * (g[j] / n + l2 * w[j]);
  }
  return (row) => 1 / (1 + Math.exp(-row.reduce((t, v, j) => t + (w[j] * (v - mean[j])) / dev[j], b)));
}

const breakEvenAt = (price: number, a: number) => {
  const cost = (2 * TAKER_FEE * price) / a;
  return (LEARN.stopAtr + cost) / (LEARN.targetAtr + LEARN.stopAtr);
};

function examine(results: number[], wins: number): Exam {
  const n = results.length;
  if (!n) return { trades: 0, winRate: null, averageR: null, proven: false };
  const mean = results.reduce((s, r) => s + r, 0) / n;
  const variance = n > 1 ? results.reduce((s, r) => s + (r - mean) ** 2, 0) / (n - 1) : Infinity;
  const proven = n >= LEARN.minTrades && mean - LEARN.confidence * Math.sqrt(variance / n) > 0;
  return { trades: n, winRate: wins / n, averageR: mean, proven };
}

const quantile = (sorted: number[], q: number) =>
  sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];

/** Moves over `h` candles that ended by candle `to`, relative to their expected size. */
function moves(candles: Candle[], h: number, from: number, to: number, size: (i: number) => number): number[] {
  const list: number[] = [];
  for (let i = Math.max(from, VOLATILITY_WARMUP); i + h <= to; i++) {
    list.push((candles[i + h].close / candles[i].close - 1) / size(i));
  }
  return list;
}

function edges(list: number[]): [number, number] {
  const tail = (1 - LEARN.coverage) / 2;
  const sorted = [...list].sort((x, y) => x - y);
  return [quantile(sorted, tail), quantile(sorted, 1 - tail)];
}

/** Learns from candles up to `until`; gives the expected range after candle i as shares of its close. */
export function rangeFrom(candles: Candle[], h: number, until: number, learnSize = rangeVolatility(candles)) {
  const size = learnSize(h, until);
  const [low, high] = edges(moves(candles, h, 0, until, size));
  return (i: number) => ({ low: 1 + low * size(i), high: 1 + high * size(i) });
}

/** `candles` must be closed. Null when there is too little history. */
export function learn(candles: Candle[]): Learned | null {
  const { rows, atr: a } = features(candles);
  const usable = rows.flatMap((r, i) => (r ? [i] : []));
  if (usable.length < 1000) return null;
  const split = usable[Math.floor(usable.length * LEARN.trainShare)];
  const last = candles.length - 1;
  const lastRow = rows[last];
  if (!lastRow) return null;

  const plan = (side: Side): Plan => {
    const known = usable.flatMap((i) => {
      const o = outcome(candles, i, side, a[i]);
      return o ? [{ i, row: rows[i]!, ...o }] : [];
    });
    // Outcomes reaching into the exam period would leak it into the learning.
    const older = known.filter((s) => s.i + LEARN.maxHold < split);
    const model = fit(
      older.map((s) => s.row),
      older.map((s) => s.hit),
    );
    const results: number[] = [];
    let wins = 0;
    let busyUntil = -1;
    for (const s of known) {
      if (s.i < split || s.i < busyUntil) continue;
      if (model(s.row) < breakEvenAt(candles[s.i].close, a[s.i]) + LEARN.margin) continue;
      results.push(s.r);
      if (s.r > 0) wins++;
      busyUntil = s.exit;
    }
    // The exam is over, so today's estimate may use everything.
    const final = fit(
      known.map((s) => s.row),
      known.map((s) => s.hit),
    );
    const entry = candles[last].close;
    const dir = side === "long" ? 1 : -1;
    return {
      side,
      entry,
      target: entry + dir * LEARN.targetAtr * a[last],
      stop: entry - dir * LEARN.stopAtr * a[last],
      probability: final(lastRow),
      breakEven: breakEvenAt(entry, a[last]),
      exam: examine(results, wins),
    };
  };

  const learnSize = rangeVolatility(candles);
  const touchSize = volatility(candles);
  const ranges = LEARN.horizons.map((h): Range => {
    const sizeThen = learnSize(h, split - 1);
    const [low, high] = edges(moves(candles, h, 0, split - 1, sizeThen));
    const later = moves(candles, h, split, last, sizeThen);
    const now = rangeFrom(candles, h, last, learnSize)(last);
    return {
      candles: h,
      low: candles[last].close * now.low,
      high: candles[last].close * now.high,
      held: later.filter((m) => m >= low && m <= high).length / later.length,
      adverse: adverseMoves(candles, h, touchSize(h, last)),
    };
  });

  const step = INTERVAL_MS[HOLD.tf];
  const hold =
    candles[0].closeTime + 1 - candles[0].time === step
      ? HOLD.hours.map((hours) => {
          const h = (hours * INTERVAL_MS["1h"]) / step;
          const known = ranges.find((r) => r.candles === h);
          return { hours, adverse: known?.adverse ?? adverseMoves(candles, h, touchSize(h, last)) };
        })
      : [];

  return {
    asOf: candles[last].closeTime + 1,
    from: candles[usable[0]].time,
    examFrom: candles[split].time,
    samples: usable.length,
    plans: { long: plan("long"), short: plan("short") },
    ranges,
    hold,
    forecast: forecast(candles),
  };
}
