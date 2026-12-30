import { LIQUIDATION, TAKER_FEE } from "@/config/analysis";
import type { Candle, OiPoint, Side } from "./types";

/**
 * Isolated-margin liquidation price for a single one-way USDT-M position.
 * Solves margin + side*qty*(P - entry) = qty*P*mmr. Ignores the maintenance
 * amount of higher tiers, funding and the liquidation fee.
 */
export function liquidationPrice(side: Side, entry: number, leverage: number, mmr: number): number {
  return side === "long" ? Math.max(0, (entry * (1 - 1 / leverage)) / (1 - mmr)) : (entry * (1 + 1 / leverage)) / (1 + mmr);
}

export interface LiqBin {
  low: number;
  high: number;
  /** Estimated USDT notional of positions liquidated in this price range. */
  long: number;
  short: number;
}

/**
 * Estimated liquidation density. Each candle in which open interest rose is
 * treated as new positions opened at its typical price: every contract has a
 * long and a short, spread over the configured leverages. A zone is dropped as
 * soon as a later candle, or the live range since the last close, trades through it.
 */
export function liquidationZones(
  candles: Candle[],
  oi: OiPoint[],
  price: number,
  live: [low: number, high: number] = [price, price],
): LiqBin[] {
  const at = new Map(oi.map((p) => [p.time, p.value]));
  const n = candles.length;
  // Extremes of all candles after i.
  const lowAfter = new Array<number>(n).fill(Math.min(price, live[0] || price));
  const highAfter = new Array<number>(n).fill(Math.max(price, live[1] || price));
  for (let i = n - 2; i >= 0; i--) {
    lowAfter[i] = Math.min(lowAfter[i + 1], candles[i + 1].low);
    highAfter[i] = Math.max(highAfter[i + 1], candles[i + 1].high);
  }

  const min = price * (1 - LIQUIDATION.maxDistance);
  const max = price * (1 + LIQUIDATION.maxDistance);
  const step = (max - min) / LIQUIDATION.bins;
  const bins: LiqBin[] = Array.from({ length: LIQUIDATION.bins }, (_, i) => ({
    low: min + i * step,
    high: min + (i + 1) * step,
    long: 0,
    short: 0,
  }));
  const add = (side: Side, p: number, usd: number) => {
    const bin = bins[Math.floor((p - min) / step)];
    if (bin) bin[side] += usd;
  };

  for (let i = 0; i < n; i++) {
    const c = candles[i];
    const before = at.get(c.time);
    const after = at.get(c.closeTime + 1);
    if (before === undefined || after === undefined || after <= before) continue;
    const entry = (c.high + c.low + c.close) / 3;
    const usd = (after - before) * entry;
    for (const { x, share } of LIQUIDATION.leverages) {
      const long = liquidationPrice("long", entry, x, LIQUIDATION.maintenanceRate);
      const short = liquidationPrice("short", entry, x, LIQUIDATION.maintenanceRate);
      if (long < lowAfter[i]) add("long", long, usd * share);
      if (short > highAfter[i]) add("short", short, usd * share);
    }
  }
  return bins.filter((b) => b.long > 0 || b.short > 0);
}

export interface RiskInput {
  side: Side;
  entry: number;
  leverage: number;
  margin: number;
  stop: number | null;
  target?: number | null;
  /** Maintenance margin rate as a fraction. */
  mmr: number;
  fee?: number;
}

export interface RiskResult {
  size: number;
  quantity: number;
  liquidation: number;
  /** Distance from entry, as a fraction. */
  liquidationDistance: number;
  /** Loss at the stop including both fees; negative means a profit. */
  stopLoss: number | null;
  fees: number | null;
  /** Gain at the target after both fees; null without a target on the right side. */
  profit: number | null;
  /** Share of such trades that must win to break even, fees included. Needs a stop and a target. */
  breakEven: number | null;
  /** Leverage so high that maintenance margin exceeds the initial margin. */
  impossible: boolean;
  /** Price reaches the liquidation level before the stop. */
  stopBeyondLiquidation: boolean;
  stopOnWrongSide: boolean;
}

export function calculateRisk(input: RiskInput): RiskResult | null {
  const { side, entry, leverage, margin, stop, target = null, mmr, fee = TAKER_FEE } = input;
  if (![entry, leverage, margin].every((v) => Number.isFinite(v) && v > 0) || leverage < 1) return null;
  if (!(mmr >= 0 && mmr < 1) || (stop !== null && !(stop > 0))) return null;
  const size = margin * leverage;
  const quantity = size / entry;
  const liquidation = liquidationPrice(side, entry, leverage, mmr);
  const dir = side === "long" ? 1 : -1;
  const fees = stop === null ? null : (size + quantity * stop) * fee;
  const stopLoss = stop === null ? null : dir * (entry - stop) * quantity + fees!;
  const reached = target !== null && dir * (target - entry) > 0;
  const profit = reached ? dir * (target - entry) * quantity - (size + quantity * target) * fee : null;
  return {
    size,
    quantity,
    liquidation,
    liquidationDistance: Math.abs(liquidation / entry - 1),
    fees,
    stopLoss,
    profit,
    breakEven: stopLoss !== null && stopLoss > 0 && profit !== null && profit > 0 ? stopLoss / (stopLoss + profit) : null,
    impossible: 1 / leverage <= mmr,
    stopBeyondLiquidation: stop !== null && dir * (stop - liquidation) <= 0,
    stopOnWrongSide: stop !== null && dir * (entry - stop) <= 0,
  };
}
