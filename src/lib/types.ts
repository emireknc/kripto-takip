export type Timeframe = "1m" | "5m" | "15m" | "1h" | "4h" | "1d";
export type Interval = Timeframe | "1w";
export type Market = "futures" | "spot";
export type Side = "long" | "short";
export type Direction = "long" | "short" | "neutral";

export interface Candle {
  /** Open time, ms since epoch. */
  time: number;
  closeTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Coin {
  /** Trading symbol on the default market, e.g. BTCUSDT. Used as the id. */
  id: string;
  base: string;
  market: Market;
  /** Price decimals. */
  decimals: number;
  /** Stock or commodity perpetual rather than a crypto coin. */
  tradfi?: boolean;
}

export interface OiPoint {
  /** Snapshot time, ms. Equals the open time of the candle starting then. */
  time: number;
  /** Open interest in contracts (coins). */
  value: number;
}

export const TIMEFRAMES: Timeframe[] = ["1m", "5m", "15m", "1h", "4h", "1d"];

export const HIGHER: Record<Exclude<Timeframe, "1m">, Interval> = {
  "5m": "15m",
  "15m": "1h",
  "1h": "4h",
  "4h": "1d",
  "1d": "1w",
};

export const INTERVAL_MS: Record<Interval, number> = {
  "1m": 60_000,
  "5m": 300_000,
  "15m": 900_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
  "1d": 86_400_000,
  "1w": 604_800_000,
};
