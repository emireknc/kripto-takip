import { LEARN } from "@/config/analysis";
import type { AnalysisTimeframe } from "./analysis";
import type { Learned } from "./learn";
import { INTERVAL_MS, type Candle, type Side } from "./types";

/** An estimate written down before its outcome was known. */
export interface Estimate {
  coinId: string;
  base: string;
  decimals: number;
  tf: AnalysisTimeframe;
  /** Length in candles. */
  candles: number;
  /** The estimate knew nothing after this moment. */
  asOf: number;
  due: number;
  price: number;
  /** Range that should hold the price at `due` with a chance of `LEARN.coverage`. */
  low: number;
  high: number;
  /** Side most of the similar past moments went to; only for the drawn forecast. */
  leans?: Side;
  /** A stop for each side and the chance that it is touched before `due`. */
  stops?: Record<Side, { price: number; chance: number }>;
  /** Version of the model in training that made this estimate, and the site's own range of that moment. */
  model?: string;
  site?: { low: number; high: number };
  result?: { price: number; low: number; high: number };
}

export const estimateId = (e: Estimate) => `${e.coinId}|${e.tf}|${e.candles}|${e.asOf}${e.model ? `|${e.model}` : ""}`;

/** Everything the site claims about a coin right now. */
export function estimates(
  coin: { id: string; base: string; decimals: number },
  tf: AnalysisTimeframe,
  l: Learned,
  chance: (moves: number[], distance: number) => number,
): Estimate[] {
  const price = l.plans.long.entry;
  const make = (candles: number, low: number, high: number): Estimate => ({
    coinId: coin.id,
    base: coin.base,
    decimals: coin.decimals,
    tf,
    candles,
    asOf: l.asOf,
    due: l.asOf + candles * INTERVAL_MS[tf],
    price,
    low,
    high,
  });
  const list = l.ranges.map((r) => {
    const e = make(r.candles, r.low, r.high);
    // The site shows no touch chances learned from 4h or 1d candles.
    if (tf === "4h" || tf === "1d") return e;
    const stop = (side: Side) => {
      const at = l.plans[side].stop;
      return { price: at, chance: chance(r.adverse[side], Math.abs(at / price - 1)) };
    };
    return { ...e, stops: { long: stop("long"), short: stop("short") } };
  });
  const f = l.forecast;
  if (f) {
    const e = make(f.low.length, f.low[f.low.length - 1], f.high[f.high.length - 1]);
    list.push(f.rose * 2 === f.matches ? e : { ...e, leans: f.rose * 2 > f.matches ? "long" : "short" });
  }
  return list;
}

/** Leaves out estimates that overlap an earlier one of the same kind: they would count the same move twice. */
export const fresh = (known: Estimate[], list: Estimate[]) =>
  list.filter((e) => !known.some((k) => k.coinId === e.coinId && k.tf === e.tf && k.candles === e.candles && k.due > e.asOf));

/** The server's record comes first; what this browser wrote down only fills in coins and timeframes it lacks. */
export function combine(shared: Estimate[], own: Estimate[]): Estimate[] {
  const covered = new Set(shared.map((e) => `${e.coinId}|${e.tf}`));
  return [...shared, ...own.filter((e) => !covered.has(`${e.coinId}|${e.tf}`))];
}

/** Null while candles of the period are missing. */
export function settle(e: Estimate, candles: Candle[]): Estimate | null {
  const rows = candles.filter((c) => c.time >= e.asOf && c.time < e.due);
  if (rows.length !== e.candles) return null;
  return {
    ...e,
    result: {
      price: rows[rows.length - 1].close,
      low: Math.min(...rows.map((c) => c.low)),
      high: Math.max(...rows.map((c) => c.high)),
    },
  };
}

export const held = (e: Estimate) => !!e.result && e.result.price >= e.low && e.result.price <= e.high;

export interface Grade {
  results: number;
  /** Different days on which the estimates were made. */
  days: number;
  held: number;
  /** Stops checked, how many were touched, and how many should have been. */
  stops: number;
  touched: number;
  expected: number;
  /** Direction calls and how many were right. */
  calls: number;
  right: number;
}

export function grade(list: Estimate[]): Grade {
  const g: Grade = { results: 0, days: 0, held: 0, stops: 0, touched: 0, expected: 0, calls: 0, right: 0 };
  const days = new Set<number>();
  for (const e of list) {
    if (!e.result) continue;
    g.results++;
    days.add(Math.floor(e.asOf / 86_400_000));
    if (held(e)) g.held++;
    if (e.stops) {
      g.stops += 2;
      g.expected += e.stops.long.chance + e.stops.short.chance;
      g.touched += +(e.result.low <= e.stops.long.price) + +(e.result.high >= e.stops.short.price);
    }
    if (e.leans) {
      g.calls++;
      if (e.leans === "long" ? e.result.price > e.price : e.result.price < e.price) g.right++;
    }
  }
  g.days = days.size;
  return g;
}

/** Coins move together, so many results from a few days still say little. */
export const ENOUGH_LIVE = { results: 100, days: 14, tolerance: 0.05 };

/** Whether the ranges hold as often as promised; null while it is too early to say. */
export function verdict(g: Grade): "good" | "narrow" | "wide" | null {
  if (g.results < ENOUGH_LIVE.results || g.days < ENOUGH_LIVE.days) return null;
  const off = g.held / g.results - LEARN.coverage;
  return Math.abs(off) <= ENOUGH_LIVE.tolerance ? "good" : off < 0 ? "narrow" : "wide";
}
