import { loadKlines, serverNow } from "./binance/api";
import { advance, type Trade } from "./journal";
import { INTERVAL_MS, type Candle, type Coin, type Interval } from "./types";

/** Finest candles that cover the gap in one request, also after days away. */
const intervalFor = (gap: number): Interval =>
  (["1m", "5m", "15m", "1h", "4h"] as const).find((i) => gap / INTERVAL_MS[i] < 950) ?? "1d";

/** Everything since `from`. The start of a long gap is filled with 1m candles, so no price is skipped. */
async function candlesSince(coin: Coin, from: number): Promise<Candle[]> {
  const gap = serverNow() - from;
  const interval = intervalFor(gap);
  const step = INTERVAL_MS[interval];
  const rows = await loadKlines(coin, interval, Math.ceil(gap / step) + 1);
  if (interval === "1m") return rows;
  const boundary = Math.ceil(from / step) * step;
  const minutes = Math.ceil((boundary - from) / INTERVAL_MS["1m"]);
  const start = minutes ? await loadKlines(coin, "1m", minutes, boundary - 1) : [];
  return [...start, ...rows.filter((c) => c.time >= boundary)];
}

/** Brings a trade up to date with the closed candles since it was last checked. */
export async function follow(coin: Coin, trade: Trade): Promise<Trade> {
  const rows = await candlesSince(coin, trade.checked);
  return advance(
    trade,
    rows.filter((c) => c.closeTime < serverNow()),
  );
}
