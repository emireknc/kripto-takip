import { loadKlines, serverNow } from "@/lib/binance/api";
import type { Drawing } from "@/lib/drawings";
import { price } from "@/lib/format";
import { advance, isDone, problem, resultR, type Trade } from "@/lib/journal";
import { summarizeDay } from "@/lib/news/digest";
import { createPersistentStore } from "@/lib/store";
import { INTERVAL_MS, type Candle, type Coin, type Interval } from "@/lib/types";
import { notify } from "./alerts";
import { analyses, analysisKey } from "./analyses";
import { coins, getTicker } from "./market";
import { news } from "./news";

/** Kept in this browser only. */
export const journal = createPersistentStore<Trade[]>("journal.v1", [], (raw) => (Array.isArray(raw) ? raw : []));

/** Writes a long or short box down. Returns a message when it cannot. */
export function addTrade(coin: Coin, d: Drawing): string | null {
  if (d.tool !== "long" && d.tool !== "short") return "Bu çizim bir pozisyon değil.";
  const [entry, target, stop] = d.points.map((p) => p.p);
  const wrong = problem(d.tool, entry, target, stop);
  if (wrong) return wrong;
  const now = serverNow();
  const score = analyses.get()[analysisKey(coin.id, "15m")]?.data?.score;
  const items = news.get().data?.items;
  const about = items && summarizeDay(items, now, [coin.base]).coins[0];
  const last = getTicker(coin.id)?.price;
  // At the market: already in. Otherwise the price has to reach the entry first.
  const inNow = last !== undefined && Math.abs(last / entry - 1) < 0.001;
  const trade: Trade = {
    id: crypto.randomUUID(),
    coinId: coin.id,
    base: coin.base,
    decimals: coin.decimals,
    side: d.tool,
    entry,
    target,
    stop,
    added: now,
    score: score?.total ?? null,
    direction: score?.direction ?? null,
    news: about?.count ? about.mood : null,
    status: inNow ? "open" : "waiting",
    ...(inNow && { filled: now }),
    checked: now,
  };
  journal.set((p) => [trade, ...p]);
  return null;
}

export const removeTrade = (id: string) => journal.set((p) => p.filter((t) => t.id !== id));

export function closeTrade(id: string) {
  journal.set((p) =>
    p.map((t) => {
      const last = getTicker(t.coinId)?.price;
      return t.id === id && t.status === "open" && last ? { ...t, status: "manual", closed: serverNow(), exit: last } : t;
    }),
  );
}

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

async function check() {
  for (const t of journal.get().filter((x) => !isDone(x))) {
    const coin = coins.get().byId.get(t.coinId);
    if (!coin) continue;
    try {
      const rows = await candlesSince(coin, t.checked);
      const next = advance(
        t,
        rows.filter((c) => c.closeTime < serverNow()),
      );
      if (next === t) continue;
      let applied = false;
      journal.set((p) =>
        p.map((x) => {
          // Closed by hand while this was loading: keep that.
          if (x.id !== t.id || isDone(x)) return x;
          applied = true;
          return next;
        }),
      );
      if (applied && isDone(next)) {
        const r = resultR(next) ?? 0;
        void notify(
          `${t.base} ${t.side} ${next.status === "target" ? "hedefe ulaştı" : "stop oldu"}`,
          `${price(next.exit!, t.decimals)}, sonuç ${r > 0 ? "+" : ""}${r.toFixed(2)}R`,
        );
      }
    } catch {
      // Tried again on the next round.
    }
  }
}

export function startJournal(): () => void {
  let timer: ReturnType<typeof setTimeout>;
  let stopped = false;
  const round = async () => {
    await check();
    if (!stopped) timer = setTimeout(round, 20_000);
  };
  timer = setTimeout(round, 5_000);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
