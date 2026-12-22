import { createStore } from "@/lib/store";
import type { Side } from "@/lib/types";

export interface Liquidation {
  key: number;
  id: string;
  /** Side of the position that was liquidated. */
  side: Side;
  price: number;
  usd: number;
  time: number;
}

export interface Totals {
  long: number;
  short: number;
  count: number;
}

export interface LiquidationState {
  since: number | null;
  /** Newest first. */
  events: Liquidation[];
  total: Totals;
  byCoin: Record<string, Totals>;
}

const KEEP = 1000;
const ZERO: Totals = { long: 0, short: 0, count: 0 };
export const LARGE_USD = 100_000;

export const liquidations = createStore<LiquidationState>({ since: null, events: [], total: ZERO, byCoin: {} });

export interface ForceOrder {
  o: { s: string; S: "BUY" | "SELL"; ap: string; p: string; z: string; T: number };
}

let nextKey = 0;

/** A SELL order closes a long; a BUY order closes a short. */
export function toLiquidation({ o }: ForceOrder): Liquidation {
  const price = +o.ap || +o.p;
  return { key: nextKey++, id: o.s, side: o.S === "SELL" ? "long" : "short", price, usd: price * +o.z, time: o.T };
}

const plus = (t: Totals = ZERO, l: Liquidation): Totals => ({ ...t, [l.side]: t[l.side] + l.usd, count: t.count + 1 });

export function addLiquidation(l: Liquidation) {
  liquidations.set((s) => ({
    since: s.since,
    events: [l, ...s.events].slice(0, KEEP),
    total: plus(s.total, l),
    byCoin: { ...s.byCoin, [l.id]: plus(s.byCoin[l.id], l) },
  }));
}
