"use client";

import { useEffect, useState } from "react";
import { BACKTEST, TAKER_FEE } from "@/config/analysis";
import { backtest, type BacktestResult } from "@/lib/backtest";
import { loadClosedKlines } from "@/lib/binance/api";
import type { AnalysisTimeframe } from "@/lib/analysis";
import { day, percent } from "@/lib/format";
import { HIGHER, INTERVAL_MS, type Coin } from "@/lib/types";
import { untilDone } from "@/state/market";
import { Info, Message, Panel } from "./ui";

function Figure({ label, children, tone = "" }: { label: string; children: React.ReactNode; tone?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`num font-semibold ${tone}`}>{children}</dd>
    </div>
  );
}

const tone = (v: number) => (v >= 0 ? "text-up" : "text-down");

/** Remount with a key when the coin or timeframe changes. */
export function BacktestPanel({ coin, tf }: { coin: Coin; tf: AnalysisTimeframe }) {
  const [result, setResult] = useState<BacktestResult | null | undefined>();
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () =>
      untilDone(async () => {
        const higher = HIGHER[tf];
        const ratio = INTERVAL_MS[higher] / INTERVAL_MS[tf];
        const [candles, high] = await Promise.all([
          loadClosedKlines(coin, tf, BACKTEST.candles),
          // Enough extra history for the higher timeframe's EMA 200.
          loadClosedKlines(coin, higher, Math.ceil(BACKTEST.candles / ratio) + 250),
        ]);
        setResult(backtest(candles, high));
        setError(null);
      }, setError),
    [coin, tf],
  );

  return (
    <Panel
      title="Geçmiş testi"
      note={`${tf}, yalnızca mum verisi`}
      action={
        <Info label="Geçmiş testi nasıl yapılır?">
          <p>
            Trend, momentum, üst zaman dilimi ve hacim kullanılır. Açık pozisyon, funding ve long/short oranı teste dahil
            değildir.
          </p>
          <p>Sinyal mum kapanışında oluşur, işlem bir sonraki mumun açılışında yapılır. Puan nötre dönünce pozisyon kapanır.</p>
          <p>
            Kaldıraçsız, her işlemde tüm bakiye. Komisyon her yönde %{(TAKER_FEE * 100).toFixed(2)}. Funding ve fiyat kayması
            dahil değil, gerçek sonuç daha kötü olabilir.
          </p>
        </Info>
      }
    >
      {result === undefined ? (
        <Message error={!!error}>{error ? `Geçmiş veri yüklenemedi: ${error} Yeniden deneniyor.` : "Test çalışıyor…"}</Message>
      ) : result === null ? (
        <Message>Test için yeterli geçmiş veri yok.</Message>
      ) : (
        <div className="space-y-3 p-3">
          <p className="text-xs text-muted">
            {day(result.from)} – {day(result.to)}, {result.candles.toLocaleString("en-US")} mum
          </p>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <Figure label="Komisyon sonrası getiri" tone={tone(result.returnAfterFees)}>
              {percent(result.returnAfterFees * 100)}
            </Figure>
            <Figure label="Al ve tut getirisi" tone={tone(result.buyHold)}>
              {percent(result.buyHold * 100)}
            </Figure>
            <Figure label="İşlem sayısı">{result.trades}</Figure>
            <Figure label="Kazanma oranı">{result.winRate === null ? "—" : `${(result.winRate * 100).toFixed(1)}%`}</Figure>
            <Figure label="En büyük düşüş">-{(result.maxDrawdown * 100).toFixed(2)}%</Figure>
            <Figure label="Al ve tut en büyük düşüş">-{(result.buyHoldDrawdown * 100).toFixed(2)}%</Figure>
          </dl>
          <p className="text-sm text-muted">
            {result.returnAfterFees < 0
              ? "Bu dönemde puanı izlemek zarar ettirdi. Puanı tek başına işlem sinyali olarak kullanma."
              : result.returnAfterFees < result.buyHold
                ? "Bu dönemde puanı izlemek, al ve tuttan daha az kazandırdı."
                : "Bu dönemde puan al ve tutu geçti. Geçmiş sonuç geleceği garanti etmez."}
          </p>
        </div>
      )}
    </Panel>
  );
}
