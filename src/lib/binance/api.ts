import type { FlowCandle } from "../shadow";
import type { Candle, Coin, Interval, Market, OiPoint, Timeframe } from "../types";
import { getJson } from "./http";

const FAPI = "https://fapi.binance.com";
const SPOT_API = "https://api.binance.com";

/** Difference between Binance's clock and this device's clock. */
let clockOffset = 0;
let clockSync: Promise<void> | null = null;
export const serverNow = () => Date.now() + clockOffset;

export function syncClock(): Promise<void> {
  clockSync ??= (async () => {
    try {
      const start = Date.now();
      const { serverTime } = await getJson<{ serverTime: number }>(`${FAPI}/fapi/v1/time`, 2);
      const end = Date.now();
      // Slow answers would make the estimate worse than the device clock.
      if (end - start < 5_000) clockOffset = serverTime - (start + end) / 2;
    } catch {
      clockSync = null;
    }
  })();
  return clockSync;
}

interface RawSymbol {
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  status: string;
  contractType?: string;
  filters: { filterType: string; tickSize?: string }[];
}

function decimalsOf(s: RawSymbol): number {
  const tick = s.filters.find((f) => f.filterType === "PRICE_FILTER")?.tickSize ?? "0.01";
  const trimmed = tick.replace(/0+$/, "");
  return trimmed.includes(".") ? trimmed.split(".")[1].length : 0;
}

const COINS_KEY = "coins.v1";
const COINS_TTL = 6 * 3_600_000;

let coinRequest: Promise<Coin[]> | null = null;

/** Cached for 6 hours; parallel callers share one request. */
export function loadCoins(): Promise<Coin[]> {
  coinRequest ??= fetchCoins().catch((e) => {
    coinRequest = null;
    throw e;
  });
  return coinRequest;
}

async function fetchCoins(): Promise<Coin[]> {
  try {
    const cached = JSON.parse(localStorage.getItem(COINS_KEY) ?? "null");
    if (cached && Date.now() - cached.at < COINS_TTL) return cached.coins;
  } catch {
    // Unreadable cache: fetch again.
  }
  const [fut, spot] = await Promise.all([
    getJson<{ symbols: RawSymbol[] }>(`${FAPI}/fapi/v1/exchangeInfo`),
    getJson<{ symbols: RawSymbol[] }>(
      `${SPOT_API}/api/v3/exchangeInfo?permissions=SPOT&symbolStatus=TRADING&showPermissionSets=false`,
    ),
  ]);
  const coins = mergeCoins(fut.symbols, spot.symbols);
  try {
    localStorage.setItem(COINS_KEY, JSON.stringify({ at: Date.now(), coins }));
  } catch {
    // Not cached; fetched again next time.
  }
  return coins;
}

export function mergeCoins(futures: RawSymbol[], spot: RawSymbol[]): Coin[] {
  const map = new Map<string, Coin>();
  for (const s of futures) {
    const perpetual = s.contractType === "PERPETUAL" || s.contractType === "TRADIFI_PERPETUAL";
    if (!perpetual || s.quoteAsset !== "USDT" || s.status !== "TRADING") continue;
    map.set(s.symbol, {
      id: s.symbol,
      base: s.baseAsset,
      market: "futures",
      decimals: decimalsOf(s),
      ...(s.contractType === "TRADIFI_PERPETUAL" && { tradfi: true }),
    });
  }
  for (const s of spot) {
    if (s.quoteAsset !== "USDT" || s.status !== "TRADING" || map.has(s.symbol)) continue;
    map.set(s.symbol, { id: s.symbol, base: s.baseAsset, market: "spot", decimals: decimalsOf(s) });
  }
  return [...map.values()];
}

/** SHIB trades on futures as 1000SHIB; finds that contract for a spot coin. */
export function multipliedContract(coin: Coin, coins: Coin[]): Coin | undefined {
  if (coin.market !== "spot") return undefined;
  return coins.find(
    (c) => c.market === "futures" && /^(1000000|1000|1M)/.test(c.base) && c.base.replace(/^(1000000|1000|1M)/, "") === coin.base,
  );
}

export interface Ticker {
  price: number;
  /** 24h change in %. */
  change: number;
  /** 24h volume in USDT. */
  volume: number;
}

export async function loadTickers(market: Market): Promise<[string, Ticker][]> {
  const url = market === "futures" ? `${FAPI}/fapi/v1/ticker/24hr` : `${SPOT_API}/api/v3/ticker/24hr`;
  const rows = await getJson<{ symbol: string; lastPrice: string; priceChangePercent: string; quoteVolume: string }[]>(url);
  return rows.map((r) => [r.symbol, { price: +r.lastPrice, change: +r.priceChangePercent, volume: +r.quoteVolume }]);
}

type RawKline = [number, string, string, string, string, string, number, string, number, string, ...unknown[]];

async function klines(coin: Coin, interval: Interval, limit: number, endTime?: number): Promise<Candle[]> {
  const base = coin.market === "futures" ? `${FAPI}/fapi/v1/klines` : `${SPOT_API}/api/v3/klines`;
  const q = new URLSearchParams({ symbol: coin.id, interval, limit: String(limit) });
  if (endTime) q.set("endTime", String(endTime));
  const rows = await getJson<RawKline[]>(`${base}?${q}`);
  return rows.map((r) => ({ time: r[0], open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[5], closeTime: r[6] }));
}

/** Newest candles, oldest first; the last one is still forming. Pages backwards. */
export async function loadKlines(coin: Coin, interval: Interval, count: number, before?: number): Promise<Candle[]> {
  const page = coin.market === "futures" ? 1500 : 1000;
  let out: Candle[] = [];
  while (out.length < count) {
    const limit = Math.min(page, count - out.length);
    const rows = await klines(coin, interval, limit, out[0] ? out[0].time - 1 : before);
    out = [...rows, ...out];
    if (rows.length < limit) break;
  }
  return out;
}

export async function loadClosedKlines(coin: Coin, interval: Interval, count: number): Promise<Candle[]> {
  await syncClock();
  const rows = await loadKlines(coin, interval, count);
  const now = serverNow();
  return rows.filter((c) => c.closeTime < now);
}

/** Closed futures 1h candles with money traded, number of trades and share bought by takers. At most 1500. */
export async function loadFlowCandles(coin: Coin, count: number): Promise<FlowCandle[]> {
  await syncClock();
  const q = new URLSearchParams({ symbol: coin.id, interval: "1h", limit: String(count) });
  const rows = await getJson<RawKline[]>(`${FAPI}/fapi/v1/klines?${q}`);
  const now = serverNow();
  return rows
    .map((r) => ({
      time: r[0],
      open: +r[1],
      high: +r[2],
      low: +r[3],
      close: +r[4],
      volume: +r[5],
      closeTime: r[6],
      quoteVolume: +r[7],
      trades: r[8],
      takerBuy: +r[9],
    }))
    .filter((c) => c.closeTime < now);
}

export async function loadOpenInterest(symbol: string, period: Timeframe): Promise<OiPoint[]> {
  const rows = await getJson<{ sumOpenInterest: string; timestamp: number }[]>(
    `${FAPI}/futures/data/openInterestHist?symbol=${encodeURIComponent(symbol)}&period=${period}&limit=500`,
  );
  return rows.map((r) => ({ time: r.timestamp, value: +r.sumOpenInterest }));
}

export async function loadLongShortRatio(symbol: string, period: Timeframe): Promise<number[]> {
  const rows = await getJson<{ longShortRatio: string }[]>(
    `${FAPI}/futures/data/globalLongShortAccountRatio?symbol=${encodeURIComponent(symbol)}&period=${period}&limit=200`,
  );
  return rows.map((r) => +r.longShortRatio);
}

let intervals: Promise<Map<string, number>> | null = null;

/** Hours between funding payments; Binance lists only coins that were adjusted. */
export async function fundingHours(symbol: string): Promise<number> {
  intervals ??= getJson<{ symbol: string; fundingIntervalHours: number }[]>(`${FAPI}/fapi/v1/fundingInfo`).then(
    (rows) => new Map(rows.map((r) => [r.symbol, r.fundingIntervalHours])),
  );
  try {
    return (await intervals).get(symbol) ?? 8;
  } catch (e) {
    intervals = null;
    throw e;
  }
}

export interface Funding {
  rate: number;
  nextTime: number;
  mark: number;
}

export async function loadFunding(symbol: string): Promise<Funding> {
  const r = await getJson<{ markPrice: string; lastFundingRate: string; nextFundingTime: number }>(
    `${FAPI}/fapi/v1/premiumIndex?symbol=${encodeURIComponent(symbol)}`,
  );
  return { rate: +r.lastFundingRate, nextTime: r.nextFundingTime, mark: +r.markPrice };
}
