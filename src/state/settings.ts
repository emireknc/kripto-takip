import { createPersistentStore } from "@/lib/store";
import type { Visit } from "@/lib/suggest";

export const DEFAULT_WATCHLIST = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT"];

export const watchlist = createPersistentStore<string[]>("watchlist.v1", DEFAULT_WATCHLIST, (raw) =>
  Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : DEFAULT_WATCHLIST,
);

export const toggleWatch = (id: string) =>
  watchlist.set((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

export interface Settings {
  ema20: boolean;
  ema50: boolean;
  ema200: boolean;
  rsi: boolean;
  macd: boolean;
  bollinger: boolean;
  vwap: boolean;
  logScale: boolean;
  levels: boolean;
  zones: boolean;
  forecast: boolean;
  /** Smallest liquidation shown in the feed, USDT. */
  minLiquidation: number;
  /** Notify when a watchlist coin's 15m label changes. */
  directionAlerts: boolean;
}

const DEFAULTS: Settings = {
  ema20: true,
  ema50: true,
  ema200: true,
  rsi: true,
  macd: false,
  bollinger: false,
  vwap: false,
  logScale: false,
  levels: true,
  zones: true,
  forecast: true,
  minLiquidation: 0,
  directionAlerts: false,
};

export const settings = createPersistentStore<Settings>("settings.v1", DEFAULTS, (raw) => ({
  ...DEFAULTS,
  ...(raw && typeof raw === "object" ? raw : {}),
}));

export const setSetting = <K extends keyof Settings>(key: K, value: Settings[K]) =>
  settings.set((prev) => ({ ...prev, [key]: value }));

/** Coin pages opened in this browser. Never leaves the device. */
export const visits = createPersistentStore<Visit[]>("visits.v1", [], (raw) => (Array.isArray(raw) ? raw : []));

/** One entry per coin per day, so reloading does not count twice. */
export const recordVisit = (visit: Visit) =>
  visits.set((prev) => {
    const day = (t: number) => Math.floor(t / 86_400_000);
    if (prev.some((v) => v.id === visit.id && day(v.time) === day(visit.time))) return prev;
    return [visit, ...prev].slice(0, 100);
  });
