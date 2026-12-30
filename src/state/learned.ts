import { say } from "@/lib/lang";
import { useEffect } from "react";
import { LEARN } from "@/config/analysis";
import type { AnalysisTimeframe } from "@/lib/analysis";
import { loadClosedKlines, loadFlowCandles, serverNow } from "@/lib/binance/api";
import type { Learned } from "@/lib/learn";
import { FLOW_CANDLES, usableModel, withModel, type ShadowModel } from "@/lib/shadow";
import { createStore, useStore } from "@/lib/store";
import { INTERVAL_MS, type Candle, type Coin } from "@/lib/types";
import { writeDown } from "./scorecard";

export interface LearnedEntry {
  /** null: too little history. */
  data?: Learned | null;
  error?: string;
}

const learned = createStore<Record<string, LearnedEntry>>({});
const history = new Map<string, Candle[]>();
const running = new Map<string, Promise<void>>();
const waiting = new Map<string, { done: (r: Learned | null) => void; fail: (e: Error) => void }>();
let worker: Worker | undefined;

function runLearning(key: string, candles: Candle[]): Promise<Learned | null> {
  if (!worker) {
    worker = new Worker(new URL("../lib/learn.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<{ key: string; result: Learned | null }>) => {
      waiting.get(e.data.key)?.done(e.data.result);
      waiting.delete(e.data.key);
    };
    worker.onerror = () => {
      waiting.forEach((w) => w.fail(new Error(say("Hesaplama durdu.", "The calculation stopped."))));
      waiting.clear();
      worker = undefined;
    };
  }
  return new Promise((done, fail) => {
    waiting.set(key, { done, fail });
    worker!.postMessage({ key, candles });
  });
}

let model: { at: number; value: Promise<ShadowModel | null> } | undefined;

/** The learned model, once a part of it has passed its exam. Asked for at most once an hour. */
function passedModel(): Promise<ShadowModel | null> {
  if (!model || Date.now() - model.at > 3_600_000) {
    const value = fetch("/api/model", { signal: AbortSignal.timeout(20_000) })
      .then(async (res) => {
        const raw: unknown = res.ok ? await res.json() : null;
        return usableModel(raw, serverNow()) ? raw : null;
      })
      .catch(() => null);
    model = { at: Date.now(), value };
  }
  return model.value;
}

/** Uses the model where it proved better; without it the site's own ranges stay. */
async function improve(coin: Coin, tf: AnalysisTimeframe, data: Learned): Promise<Learned> {
  if (tf !== "1h" || coin.market !== "futures") return data;
  const m = await passedModel();
  if (!m || !Object.values(m.horizons).some((h) => h.edges[coin.id])) return data;
  return loadFlowCandles(coin, FLOW_CANDLES)
    .then((candles) => withModel(data, m, coin.id, candles))
    .catch(() => data);
}

const keyOf = (coin: Coin, tf: AnalysisTimeframe) => `${coin.id}|${tf}`;

/** Loads only candles missing since last time, then learns again from all of them. */
function refresh(coin: Coin, tf: AnalysisTimeframe): Promise<void> {
  const key = keyOf(coin, tf);
  const current = running.get(key);
  if (current) return current;
  const task = (async () => {
    try {
      const old = history.get(key) ?? [];
      const missing = old.length ? Math.ceil((serverNow() - old[old.length - 1].time) / INTERVAL_MS[tf]) + 1 : LEARN.candles;
      const rows = await loadClosedKlines(coin, tf, Math.min(LEARN.candles, missing));
      const first = rows[0]?.time ?? Infinity;
      const candles = [...old.filter((c) => c.time < first), ...rows].slice(-LEARN.candles);
      history.set(key, candles);
      const own = await runLearning(key, candles);
      const data = own && (await improve(coin, tf, own));
      learned.set((p) => ({ ...p, [key]: { data } }));
      if (data) writeDown(coin, tf, data);
    } catch (e) {
      const error = e instanceof Error ? e.message : "Bilinmeyen hata";
      learned.set((p) => ({ ...p, [key]: { ...p[key], error } }));
    } finally {
      running.delete(key);
    }
  })();
  running.set(key, task);
  return task;
}

/** Learns again whenever a candle closes. One coin at a time, to spare Binance's limits. */
export function useLearned(list: Coin[], tf: AnalysisTimeframe): Record<string, LearnedEntry> {
  const all = useStore(learned);
  const ids = list.map((c) => c.id).join(",");
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const round = async () => {
      for (const coin of list) {
        if (stopped) return;
        const entry = learned.get()[keyOf(coin, tf)];
        const next = entry?.data ? entry.data.asOf + INTERVAL_MS[tf] + 5_000 : 0;
        if (entry?.data === null && !entry.error) continue;
        if (serverNow() > next) await refresh(coin, tf);
      }
      if (!stopped) timer = setTimeout(round, 15_000);
    };
    void round();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
    // The list is rebuilt on every render; its ids say whether it changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, tf]);
  return Object.fromEntries(list.map((c) => [c.id, all[keyOf(c, tf)] ?? {}]));
}
