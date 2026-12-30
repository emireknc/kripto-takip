import { say } from "@/lib/lang";
import type { AnalysisTimeframe } from "@/lib/analysis";
import { serverNow } from "@/lib/binance/api";
import type { Drawing } from "@/lib/drawings";
import { follow } from "@/lib/follow";
import { price } from "@/lib/format";
import { alreadyOver, isDone, isFollowed, newer, problem, resultR, UUID, type Context, type Line, type Trade } from "@/lib/journal";
import { liquidationZones } from "@/lib/liquidation";
import { summarizeDay } from "@/lib/news/digest";
import { createPersistentStore, createStore } from "@/lib/store";
import type { Coin, Side } from "@/lib/types";
import { notify } from "./alerts";
import { analyses, analysisKey } from "./analyses";
import { coins, getTicker } from "./market";
import { news } from "./news";

/** Kept in this browser, and on the server too once a code is set. */
export const journal = createPersistentStore<Trade[]>("journal.v1", [], (raw) => (Array.isArray(raw) ? raw : []));

/** The random code this journal is stored under on the server; null keeps it in this browser. */
export const journalCode = createPersistentStore<string | null>("journalCode.v1", null, (raw) =>
  typeof raw === "string" && UUID.test(raw) ? raw : null,
);
/** Deleted here, not yet deleted on the server. */
const removed = createPersistentStore<string[]>("journalRemoved.v1", [], (raw) => (Array.isArray(raw) ? raw : []));
export const syncFailed = createStore(false);
/** Ids of the trades the server is known to have. */
export const onServer = createStore<ReadonlySet<string>>(new Set());

export function connectJournal(code: string | null) {
  if (code === journalCode.get()) return;
  removed.set([]);
  journalCode.set(code);
  onServer.set(new Set());
  syncFailed.set(false);
  void sync();
}

let syncing = false;
let again = false;

/** Sends this browser's trades and takes over what changed elsewhere. */
async function sync() {
  const code = journalCode.get();
  if (!code) return;
  if (syncing) {
    again = true;
    return;
  }
  syncing = true;
  try {
    const sent = journal.get().slice(0, 500);
    const gone = removed.get().slice(0, 500);
    const res = await fetch("/api/journal", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code, trades: sent, removed: gone }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(String(res.status));
    const list = (await res.json()) as Trade[];
    if (journalCode.get() !== code) return;
    removed.set((p) => p.filter((id) => !gone.includes(id)));
    const hidden = new Set(removed.get());
    const known = new Set([...sent, ...list].map((t) => t.id));
    journal.set((p) => {
      const mine = new Map(p.map((t) => [t.id, t]));
      const merged = list.map((t) => (mine.has(t.id) ? newer(t, mine.get(t.id)!) : t));
      // Written down while this was on its way.
      const extra = p.filter((t) => !known.has(t.id));
      return [...extra, ...merged].filter((t) => !hidden.has(t.id)).sort((a, b) => b.added - a.added);
    });
    onServer.set(new Set(list.map((t) => t.id)));
    syncFailed.set(false);
  } catch {
    syncFailed.set(true);
  } finally {
    syncing = false;
    if (again) {
      again = false;
      void sync();
    }
  }
}

/** Writes a long or short box down. Returns a message when it cannot. */
export function addTrade(coin: Coin, d: Drawing): Trade | string {
  if (d.tool !== "long" && d.tool !== "short") return say("Bu çizim bir pozisyon değil.", "This drawing is not a position.");
  const [entry, target, stop] = d.points.map((p) => p.p);
  return addPosition(coin, { side: d.tool, entry, target, stop });
}

export interface Position {
  side: Side;
  entry: number;
  target: number;
  stop: number;
  /** Kinds of other drawings on the chart. */
  tools?: string[];
  lines?: Line[];
  leverage?: number;
  /** Only when it comes before the stop. */
  liquidation?: number;
  tf?: AnalysisTimeframe;
  /** The visitor is already in at `entry`; otherwise the price has to reach it first. */
  entered?: boolean;
}

/** The densest estimated liquidation zones on each side at this moment. */
function densestZones(coin: Coin, tf: AnalysisTimeframe): Context["zones"] {
  const data = analyses.get()[analysisKey(coin.id, tf)]?.data;
  if (!data?.oi) return [];
  const bins = liquidationZones(data.candles, data.oi, getTicker(coin.id)?.price ?? data.price);
  const top = (side: Side) => bins.filter((b) => b[side] > 0).sort((a, b) => b[side] - a[side]).slice(0, 5);
  return [...new Set([...top("long"), ...top("short")])].map((b) => ({
    price: +((b.low + b.high) / 2).toFixed(coin.decimals),
    long: Math.round(b.long),
    short: Math.round(b.short),
  }));
}

/** Writes a position down. Returns a message when it cannot. */
export function addPosition(coin: Coin, position: Position): Trade | string {
  const { side, entry, target, stop, tools, lines, leverage, liquidation, tf = "15m", entered } = position;
  const wrong = problem(side, entry, target, stop);
  if (wrong) return wrong;
  if (isFollowed(journal.get(), { coinId: coin.id, side, entry, target, stop })) return say("Bu işlem zaten günlükte ve izleniyor.", "This trade is already in the journal and being followed.");
  const now = serverNow();
  const score = analyses.get()[analysisKey(coin.id, "15m")]?.data?.score;
  const items = news.get().data?.items;
  const about = items && summarizeDay(items, now, [coin.base]).coins[0];
  const last = getTicker(coin.id)?.price;
  const over = entered && last !== undefined ? alreadyOver(side, target, stop, last, liquidation) : null;
  if (over) return say(`Günlüğe eklenmedi. ${over}`, `Not added to the journal. ${over}`);
  // At the market counts as in, too.
  const inNow = entered || (last !== undefined && Math.abs(last / entry - 1) < 0.001);
  const trade: Trade = {
    id: crypto.randomUUID(),
    coinId: coin.id,
    base: coin.base,
    market: coin.market,
    decimals: coin.decimals,
    side,
    entry,
    target,
    stop,
    ...(liquidation && { liquidation: +liquidation.toFixed(coin.decimals) }),
    added: now,
    score: score?.total ?? null,
    direction: score?.direction ?? null,
    news: about?.count ? about.mood : null,
    status: inNow ? "open" : "waiting",
    ...(inNow && { filled: now }),
    checked: now,
    ...(tools?.length && { tools: tools.slice(0, 20) }),
    context: { tf, ...(leverage && { leverage }), lines, zones: densestZones(coin, tf) },
  };
  journal.set((p) => [trade, ...p]);
  void sync();
  return trade;
}

export function removeTrade(id: string) {
  journal.set((p) => p.filter((t) => t.id !== id));
  if (journalCode.get()) removed.set((p) => [...p, id]);
  void sync();
}

/** Ends a trade at the price the visitor really got, or corrects how one ended. */
export function closeTrade(id: string, exit: number) {
  const now = serverNow();
  journal.set((p) => p.map((t) => (t.id === id ? { ...t, status: "manual", closed: t.closed ?? now, exit, edited: now } : t)));
  void sync();
}

async function check() {
  for (const t of journal.get().filter((x) => !isDone(x))) {
    const coin = coins.get().byId.get(t.coinId);
    if (!coin) continue;
    try {
      const next = await follow(coin, t);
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
        void sync();
        const r = resultR(next) ?? 0;
        void notify(
          `${t.base} ${t.side} ${next.status === "target" ? say("hedefe ulaştı", "reached its target") : next.status === "liquidated" ? say("likide oldu (tahmini)", "was liquidated (estimate)") : say("stop oldu", "hit its stop")}`,
          `${price(next.exit!, t.decimals)}${say(", sonuç", ", result")} ${r > 0 ? "+" : ""}${r.toFixed(2)}R`,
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
  void sync();
  const syncTimer = setInterval(() => void sync(), 120_000);
  return () => {
    stopped = true;
    clearTimeout(timer);
    clearInterval(syncTimer);
  };
}
