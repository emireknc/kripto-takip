"use client";

import { useEffect, useMemo } from "react";
import { FUTURES_MARKET, openStream, SPOT } from "@/lib/binance/ws";
import { syncClock } from "@/lib/binance/api";
import { DIRECTION_LABEL } from "@/components/ui";
import { price as fmtPrice } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { Direction } from "@/lib/types";
import { alerts, directionChanges, dismissToast, isHit, notify, removeAlert, toasts } from "@/state/alerts";
import { analyses, analysisKey, startAnalyses, track } from "@/state/analyses";
import { startJournal } from "@/state/journal";
import { startScorecard } from "@/state/scorecard";
import { addLiquidation, liquidations, toLiquidation, type ForceOrder } from "@/state/liquidations";
import { coins, getTicker, putTickers, startMarket, tickerVersion } from "@/state/market";
import { settings, watchlist } from "@/state/settings";

interface MiniTicker {
  s: string;
  c: string;
  o: string;
  q: string;
}

const toTicker = (t: MiniTicker) => ({ price: +t.c, change: +t.o ? (+t.c / +t.o - 1) * 100 : 0, volume: +t.q });

function checkAlerts() {
  for (const a of alerts.get()) {
    const t = getTicker(a.id);
    if (!t || !isHit(a, t.price)) continue;
    removeAlert(a.key);
    const coin = coins.get().byId.get(a.id);
    const d = coin?.decimals ?? 2;
    void notify(`${coin?.base ?? a.id} fiyat alarmı`, `Fiyat ${fmtPrice(t.price, d)}. Hedefin: ${fmtPrice(a.price, d)}.`);
  }
}

/** Runs everything that must survive page changes: streams, analyses, alerts. */
export function Engine() {
  const { byId } = useStore(coins);
  const watched = useStore(watchlist);
  const alarmed = useStore(alerts);
  const messages = useStore(toasts);

  useEffect(() => {
    void syncClock();
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
    const stops = [startMarket(), startAnalyses(), startJournal(), startScorecard(), tickerVersion.subscribe(checkAlerts)];
    if (liquidations.get().since === null) liquidations.set((s) => ({ ...s, since: Date.now() }));
    stops.push(
      openStream({
        name: "Vadeli fiyatlar",
        base: FUTURES_MARKET,
        streams: ["!miniTicker@arr", "!forceOrder@arr"],
        onMessage(data, stream) {
          if (stream === "!forceOrder@arr") {
            const l = toLiquidation(data as ForceOrder);
            if (l.id.endsWith("USDT")) addLiquidation(l);
            return;
          }
          const known = coins.get().byId;
          putTickers((data as MiniTicker[]).filter((t) => known.get(t.s)?.market === "futures").map((t) => [t.s, toTicker(t)]));
        },
      }),
    );
    return () => stops.forEach((s) => s());
  }, []);

  // Spot-only coins are not in the futures stream.
  const spotKey = useMemo(
    () =>
      [...new Set([...watched, ...alarmed.map((a) => a.id)])]
        .filter((id) => byId.get(id)?.market === "spot")
        .sort()
        .join(","),
    [watched, alarmed, byId],
  );
  useEffect(() => {
    if (!spotKey) return;
    return openStream({
      name: "Spot fiyatlar",
      base: SPOT,
      streams: spotKey.split(",").map((id) => `${encodeURIComponent(id.toLowerCase())}@miniTicker`),
      onMessage: (d) => putTickers([[(d as MiniTicker).s, toTicker(d as MiniTicker)]]),
      staleMs: 300_000, // quiet coins may not trade for minutes
    });
  }, [spotKey]);

  // Labels for the watchlist, and an alert when one changes.
  useEffect(() => {
    const stops = watched.map((id) => track(analysisKey(id, "15m")));
    const seen = new Map<string, Direction>();
    const check = () => {
      const changes = directionChanges(seen, watched, (id) => analyses.get()[analysisKey(id, "15m")]?.data?.score.direction);
      if (!settings.get().directionAlerts) return;
      for (const { id, from, to } of changes)
        void notify(`${id.replace(/USDT$/, "")} yönü değişti (15m)`, `${DIRECTION_LABEL[from]} → ${DIRECTION_LABEL[to]}`);
    };
    check();
    stops.push(analyses.subscribe(check));
    return () => stops.forEach((s) => s());
  }, [watched]);

  return (
    <div role="status" className="fixed inset-x-3 bottom-3 z-50 flex flex-col gap-2 sm:left-auto sm:w-80">
      {messages.map((t) => (
        <div key={t.key} className="flex items-start gap-3 rounded-lg border border-accent bg-raised p-3 shadow-xl">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t.title}</p>
            <p className="text-sm text-muted">{t.body}</p>
          </div>
          <button onClick={() => dismissToast(t.key)} aria-label="Bildirimi kapat" className="btn-icon">
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
