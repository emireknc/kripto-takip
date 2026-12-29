import { LEARN } from "@/config/analysis";
import type { Learned } from "./learn";
import { RELEASE_KINDS, RELEASES, type Release } from "./releases";
import type { Estimate } from "./scorecard";
import type { Candle } from "./types";

/**
 * Runs the model that lab/shadow.py teaches every night on GitHub. The inputs
 * must stay the same as `features` and `table` there; shadow.test.ts compares them.
 */

/** Candle with what the model also looks at. */
export interface FlowCandle extends Candle {
  quoteVolume: number;
  trades: number;
  takerBuy: number;
}

/** A leaf value, or [input, limit, tree when at or below it, tree when above it]. */
type Tree = number | [number, number, Tree, Tree];

interface Horizon {
  weights: number[];
  trees: Tree[];
  edges: Record<string, [number, number]>;
}

export interface ExamResult {
  hours: number;
  /** Share by which the range error is lower than the site's own; `low` and `high` say how sure that is. */
  gain: number;
  low: number;
  high: number;
  held: number;
  passed: boolean;
}

export interface ShadowModel {
  version: string;
  trainedTo: number;
  exam: { days: number; counted: number; first: number; every: number; results: ExamResult[] };
  /** By length in hours. */
  horizons: Record<string, Horizon>;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Candles an estimate needs: older ones no longer change it. */
export const FLOW_CANDLES = 1500;
const SHORTEST = 1000;
/** An old model is not used: the nightly run must have stopped. */
const OLDEST = 10 * DAY;

const treeValue = (tree: Tree, x: number[]): number =>
  typeof tree === "number" ? tree : treeValue(x[tree[0]] <= tree[1] ? tree[2] : tree[3], x);

/** Inputs at the close of candle i, for the linear part and for the trees. */
function inputs(c: FlowCandle[], i: number, h: number, releases: Release[]): { linear: number[]; trees: number[] } {
  const mean = (n: number, of: (j: number) => number) => {
    let sum = 0;
    for (let j = i - n + 1; j <= i; j++) sum += of(j);
    return sum / n;
  };
  const move = (j: number) => Math.log(c[j].close / c[j - 1].close);
  const size = (n: number, of: (j: number) => number) => 0.5 * Math.log(mean(n, (j) => of(j) ** 2) + 1e-12);
  const busy = (of: (j: number) => number) => Math.log((mean(6, of) + 1) / (mean(480, of) + 1));
  let atr = c[0].high - c[0].low;
  for (let j = 1; j <= i; j++) {
    const before = c[j - 1].close;
    atr += (Math.max(c[j].high - c[j].low, Math.abs(c[j].high - before), Math.abs(c[j].low - before)) - atr) / 14;
  }
  const close = c[i].time + HOUR;
  const middle = new Date(close + (h * HOUR) / 2);
  const angle = ((middle.getUTCHours() + middle.getUTCMinutes() / 60) / 24) * 2 * Math.PI;
  /** Monday is 0. */
  const weekday = (t: Date) => (t.getUTCDay() + 6) % 7;

  const base = [Math.log(atr / c[i].close + 1e-9), ...[6, 24, 96, 480].map((n) => size(n, move))];
  const more = [
    size(12, (j) => Math.log(c[j].high / c[j].low)),
    size(168, move),
    busy((j) => c[j].quoteVolume),
    busy((j) => c[j].trades),
    mean(6, (j) => c[j].takerBuy) / Math.max(mean(6, (j) => c[j].volume), 1e-9),
    ...[4, 24, 168].map((n) => Math.log(c[i].close / c[i - n].close)),
    new Date(close).getUTCHours(),
    weekday(new Date(close)),
  ];
  const clock = [Math.sin(angle), Math.cos(angle), Math.sin(2 * angle), Math.cos(2 * angle), +(weekday(middle) >= 5)];
  const event = RELEASE_KINDS.map((k) => +releases.some((r) => r.kind === k && r.time >= close && r.time < close + h * HOUR));
  return { linear: [...base, ...clock, ...event, 1], trees: [...base, ...more, ...clock, ...event] };
}

/** Expected range `hours` after candle i as shares of its close; null when the model cannot say. */
export function modelRange(
  model: ShadowModel,
  coinId: string,
  candles: FlowCandle[],
  hours: number,
  i = candles.length - 1,
  releases = RELEASES,
): { low: number; high: number } | null {
  const m = model.horizons[hours];
  const edges = m?.edges[coinId];
  if (!edges || i + 1 < SHORTEST) return null;
  const x = inputs(candles, i, hours, releases);
  if (![...x.linear, ...x.trees].every(Number.isFinite)) return null;
  const size = Math.exp(x.linear.reduce((s, v, j) => s + v * m.weights[j], 0) + m.trees.reduce<number>((s, t) => s + treeValue(t, x.trees), 0));
  const [low, high] = edges.map((e) => 1 + e * size);
  return low > 0 && low < high ? { low, high } : null;
}

/** Whether something downloaded is a model that can be used now. */
export function usableModel(raw: unknown, now: number): raw is ShadowModel {
  const m = raw as ShadowModel | null;
  return (
    !!m && typeof m === "object" && typeof m.version === "string" && now - m.trainedTo < OLDEST &&
    Array.isArray(m.exam?.results) && !!m.horizons && typeof m.horizons === "object"
  );
}

const passed = (model: ShadowModel, hours: number) => model.exam.results.find((r) => r.hours === hours && r.passed);

/** Only the part that passed its exam, for the visitor's browser; null when nothing did. */
export function passedModel(model: ShadowModel): ShadowModel | null {
  const horizons = Object.fromEntries(Object.entries(model.horizons).filter(([h]) => passed(model, +h)));
  return Object.keys(horizons).length ? { ...model, horizons } : null;
}

/** Puts the model's ranges in place of the site's own, on 1h and only for lengths that passed. */
export function withModel(learned: Learned, model: ShadowModel, coinId: string, candles: FlowCandle[]): Learned {
  const last = candles.at(-1);
  // Both must speak about the same moment.
  if (!last || last.closeTime + 1 !== learned.asOf) return learned;
  return {
    ...learned,
    ranges: learned.ranges.map((r) => {
      const exam = passed(model, r.candles);
      const range = exam && modelRange(model, coinId, candles, r.candles);
      return range ? { ...r, low: last.close * range.low, high: last.close * range.high, held: exam.held, model: true } : r;
    }),
  };
}

/** The model's estimates next to the site's own of the same moment, to be stored before the outcome. */
export function shadowEstimates(
  model: ShadowModel,
  coin: { id: string; base: string; decimals: number },
  candles: FlowCandle[],
  own: Learned,
): Estimate[] {
  const last = candles.at(-1);
  if (!last || last.closeTime + 1 !== own.asOf) return [];
  return own.ranges.flatMap((r) => {
    const range = modelRange(model, coin.id, candles, r.candles);
    if (!range) return [];
    return {
      coinId: coin.id,
      base: coin.base,
      decimals: coin.decimals,
      tf: "1h" as const,
      candles: r.candles,
      asOf: own.asOf,
      due: own.asOf + r.candles * HOUR,
      price: last.close,
      low: last.close * range.low,
      high: last.close * range.high,
      model: model.version,
      site: { low: r.low, high: r.high },
    };
  });
}

export interface LiveResult {
  hours: number;
  results: number;
  held: number;
  siteHeld: number;
  /** Share by which the model's range error is lower than the site's. */
  gain: number;
}

export interface ShadowStatus {
  version: string;
  trainedTo: number;
  exam: ShadowModel["exam"];
  waiting: number;
  live: LiveResult[];
  /** Latest estimates that missed. */
  misses: Estimate[];
}

/** Width of the range plus a penalty for missing it, as a share of the price; as in lab/shadow.py. */
function rangeError(e: Estimate, range: { low: number; high: number }): number {
  const end = e.result!.price;
  const penalty = 2 / (1 - LEARN.coverage);
  return (range.high - range.low + penalty * (Math.max(range.low - end, 0) + Math.max(end - range.high, 0))) / e.price;
}

export function liveResults(list: Estimate[]): LiveResult[] {
  return LEARN.horizons.flatMap((hours) => {
    const done = list.filter((e) => e.candles === hours && e.result && e.site);
    if (!done.length) return [];
    const inside = (e: Estimate, r: { low: number; high: number }) => e.result!.price >= r.low && e.result!.price <= r.high;
    const sum = (of: (e: Estimate) => number) => done.reduce((s, e) => s + of(e), 0);
    return {
      hours,
      results: done.length,
      held: sum((e) => +inside(e, e)) / done.length,
      siteHeld: sum((e) => +inside(e, e.site!)) / done.length,
      gain: 1 - sum((e) => rangeError(e, e)) / sum((e) => rangeError(e, e.site!)),
    };
  });
}
