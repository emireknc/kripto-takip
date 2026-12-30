import { say } from "@/lib/lang";
import { useEffect } from "react";
import { loadAnalysis, type Analysis, type AnalysisTimeframe } from "@/lib/analysis";
import { serverNow } from "@/lib/binance/api";
import { createStore, useStore } from "@/lib/store";
import { INTERVAL_MS } from "@/lib/types";
import { coins } from "./market";

export interface AnalysisEntry {
  data?: Analysis;
  error?: string;
}

export const analyses = createStore<Record<string, AnalysisEntry>>({});
export const analysisKey = (id: string, tf: AnalysisTimeframe) => `${id}|${tf}`;

const tracked = new Map<string, number>();
const loading = new Set<string>();
const retryAt = new Map<string, number>();

/** Wait after a close: Binance publishes open interest with a short delay. */
const SETTLE_MS = 4_000;

async function refresh(key: string) {
  const [id, tf] = key.split("|") as [string, AnalysisTimeframe];
  const coin = coins.get().byId.get(id);
  if (!coin || loading.has(key)) return;
  loading.add(key);
  try {
    const data = await loadAnalysis(coin, tf);
    analyses.set((p) => ({ ...p, [key]: { data } }));
    retryAt.delete(key);
    // Closed candle not served yet: look again shortly instead of every tick.
    if (serverNow() > data.asOf + INTERVAL_MS[tf]) retryAt.set(key, Date.now() + 15_000);
  } catch (e) {
    const error = e instanceof Error ? e.message : say("Analiz yüklenemedi.", "The analysis could not be loaded.");
    analyses.set((p) => ({ ...p, [key]: { ...p[key], error } }));
    retryAt.set(key, Date.now() + 20_000);
  } finally {
    loading.delete(key);
  }
}

function tick() {
  for (const key of tracked.keys()) {
    const tf = key.split("|")[1] as AnalysisTimeframe;
    const asOf = analyses.get()[key]?.data?.asOf;
    const due = asOf === undefined || serverNow() > asOf + INTERVAL_MS[tf] + SETTLE_MS;
    if (due && Date.now() >= (retryAt.get(key) ?? 0)) void refresh(key);
  }
}

export function track(key: string): () => void {
  tracked.set(key, (tracked.get(key) ?? 0) + 1);
  tick();
  return () => {
    const n = (tracked.get(key) ?? 1) - 1;
    if (n > 0) tracked.set(key, n);
    else tracked.delete(key);
  };
}

export function startAnalyses(): () => void {
  const timer = setInterval(tick, 2_000);
  const stop = coins.subscribe(tick);
  return () => {
    clearInterval(timer);
    stop();
  };
}

export function useAnalysis(id: string, tf: AnalysisTimeframe): AnalysisEntry {
  const key = analysisKey(id, tf);
  useEffect(() => track(key), [key]);
  return useStore(analyses)[key] ?? {};
}
