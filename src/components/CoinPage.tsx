"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { fundingHours, loadFunding, multipliedContract, type Funding } from "@/lib/binance/api";
import { FUTURES_MARKET, openStream } from "@/lib/binance/ws";
import { countdown, percent, price } from "@/lib/format";
import { useLearned } from "@/state/learned";
import { useStore } from "@/lib/store";
import { TIMEFRAMES, type Coin, type Timeframe } from "@/lib/types";
import { useAnalysis } from "@/state/analyses";
import { coins, putTickers, untilDone, useTicker } from "@/state/market";
import { recordVisit, setSetting, settings, type Settings } from "@/state/settings";
import { BAND_COLOR, Chart, EMA_COLORS, VWAP_COLOR } from "./Chart";
import { JournalPanel } from "./Journal";
import { LearnPanel } from "./Learn";
import { ScorecardPanel } from "./Scorecard";
import { DrawingBar, DrawingOptions, DrawingRail } from "./DrawingToolbar";
import type { Overlay } from "./chartPrimitives";
import { liquidationZones } from "@/lib/liquidation";
import { AlertsPanel } from "./Alerts";
import { NewsPanel } from "./News";
import { LiquidationPanel } from "./Liquidations";
import { RiskPanel } from "./RiskPanel";
import { ZonesPanel } from "./ZonesPanel";
import { BacktestPanel } from "./BacktestPanel";
import { LevelsPanel, ScorePanel } from "./ScorePanel";
import { WatchButton } from "./Search";
import { DirectionBadge, Message, Panel, useNow } from "./ui";

function useFunding(coin: Coin): { funding: Funding | null; hours: number | null; error: string | null } {
  const [funding, setFunding] = useState<Funding | null>(null);
  const [hours, setHours] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (coin.market !== "futures") return;
    const stopLoad = untilDone(async () => {
      const [f, h] = await Promise.all([loadFunding(coin.id), fundingHours(coin.id)]);
      setFunding((live) => live ?? f);
      setHours(h);
      setError(null);
    }, setError);
    const close = openStream({
      name: "Funding",
      base: FUTURES_MARKET,
      streams: [`${encodeURIComponent(coin.id.toLowerCase())}@markPrice@1s`],
      onMessage(raw) {
        const m = raw as { p: string; r: string; T: number };
        setFunding({ mark: +m.p, rate: +m.r, nextTime: m.T });
      },
    });
    return () => {
      stopLoad();
      close();
    };
  }, [coin]);
  return { funding, hours, error };
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="num text-sm font-semibold">{children}</dd>
    </div>
  );
}

function FundingStats({ coin }: { coin: Coin }) {
  const { funding, hours, error } = useFunding(coin);
  const now = useNow();
  const { list } = useStore(coins);
  if (coin.market !== "futures") {
    const other = multipliedContract(coin, list);
    return (
      <p className="max-w-md text-sm text-muted">
        {other ? (
          <>
            Bu spot parite. Vadeli piyasada{" "}
            <Link className="text-accent underline" href={`/coin/${other.id}`}>
              {other.base}
            </Link>{" "}
            adıyla işlem görüyor.
          </>
        ) : (
          "Bu coinin vadeli piyasası yok; funding ve likidasyon verisi bulunmaz. Fiyatlar spot piyasadan."
        )}
      </p>
    );
  }
  if (!funding)
    return (
      <p className="text-sm text-muted">{error ? `Funding yüklenemedi: ${error} Yeniden deneniyor.` : "Funding yükleniyor…"}</p>
    );
  return (
    <>
      <Stat label={hours ? `Funding (${hours} sa)` : "Funding"}>
        <span className={funding.rate >= 0 ? "text-up" : "text-down"}>{percent(funding.rate * 100, 4)}</span>
      </Stat>
      <Stat label="Sonraki funding">{now && funding.nextTime ? countdown(funding.nextTime - now) : "—"}</Stat>
      <Stat label="Mark fiyat">{price(funding.mark, coin.decimals)}</Stat>
    </>
  );
}

const TOGGLES: {
  key: { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
  label: string;
  color?: string;
  futuresOnly?: boolean;
}[] = [
  { key: "ema20", label: "EMA 20", color: EMA_COLORS.ema20 },
  { key: "ema50", label: "EMA 50", color: EMA_COLORS.ema50 },
  { key: "ema200", label: "EMA 200", color: EMA_COLORS.ema200 },
  { key: "bollinger", label: "Bollinger", color: BAND_COLOR },
  { key: "vwap", label: "VWAP", color: VWAP_COLOR },
  { key: "rsi", label: "RSI" },
  { key: "macd", label: "MACD" },
  { key: "logScale", label: "Log ölçek" },
  { key: "levels", label: "Destek/direnç" },
  { key: "forecast", label: "Tahmin çizimi" },
  { key: "zones", label: "Likidasyon (tahmini)", futuresOnly: true },
];

/** Lowest and highest price seen since `asOf`; NaN before the first price. */
function useRange(id: string, asOf: number | undefined): [number, number] {
  const p = useTicker(id)?.price ?? NaN;
  const [range, setRange] = useState({ asOf, low: p, high: p });
  let next = range;
  if (range.asOf !== asOf || Number.isNaN(range.low)) {
    if (range.asOf !== asOf || !Number.isNaN(p)) next = { asOf, low: p, high: p };
  } else if (p < range.low || p > range.high) {
    next = { asOf, low: Math.min(p, range.low), high: Math.max(p, range.high) };
  }
  if (next !== range) setRange(next);
  return [next.low, next.high];
}

function CoinView({ coin }: { coin: Coin }) {
  const [tf, setTf] = useState<Timeframe>("15m");
  const analysisTf = tf === "1m" ? "5m" : tf;
  const entry = useAnalysis(coin.id, analysisTf);
  const { data } = entry;
  const t = useTicker(coin.id);
  const prefs = useStore(settings);
  const [full, setFull] = useState(false);
  const screenshotRef = useRef<(() => void) | null>(null);

  const seenDirection = data?.tf === "15m" ? data.score.direction : undefined;
  useEffect(() => {
    if (seenDirection) recordVisit({ id: coin.id, direction: seenDirection, time: Date.now() });
  }, [coin.id, seenDirection]);

  // Recomputed when a candle closes or the price leaves the last closed range.
  const [low, high] = useRange(coin.id, data?.asOf);
  const bins = useMemo(() => {
    if (!data) return undefined;
    if (!data.oi) return null;
    // Both extremes since the last close can have crossed zones.
    return liquidationZones(data.candles, data.oi, data.price, [low, high]);
  }, [data, low, high]);

  // 1m candles are too short to learn from, so that chart has no forecast.
  const ahead = useLearned([coin], analysisTf)[coin.id].data?.forecast;
  const forecast = (prefs.forecast && tf !== "1m" && ahead) || null;

  const overlay = useMemo<Overlay>(
    () => ({ levels: (prefs.levels && data?.levels) || null, bins: (prefs.zones && bins) || null, forecast }),
    [data, bins, forecast, prefs.levels, prefs.zones],
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="flex items-center gap-1">
          <h1 className="text-lg font-bold">
            {coin.base}
            <span className="font-normal text-muted">/USDT</span>
          </h1>
          <WatchButton id={coin.id} base={coin.base} />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="num text-2xl font-bold">{t ? price(t.price, coin.decimals) : "—"}</span>
          {t && <span className={`num text-sm ${t.change >= 0 ? "text-up" : "text-down"}`}>{percent(t.change)}</span>}
        </div>
        {data ? (
          <DirectionBadge direction={data.score.direction} score={data.score.total} />
        ) : (
          <span className="text-xs text-muted">Yön hesaplanıyor…</span>
        )}
        <dl className="flex flex-wrap gap-x-5 gap-y-1">
          <FundingStats coin={coin} />
        </dl>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <div className="min-w-0 space-y-3">
          <section
            className={
              full
                ? "fixed inset-0 z-50 mb-0! flex flex-col overflow-y-auto bg-panel"
                : "overflow-hidden rounded-lg border border-line bg-panel"
            }
          >
            <div className="flex flex-wrap items-center gap-x-4 border-b border-line px-1 py-1">
              <div role="group" aria-label="Zaman dilimi" className="flex">
                {TIMEFRAMES.map((x) => (
                  <button key={x} aria-pressed={x === tf} onClick={() => setTf(x)} className="chip">
                    {x}
                  </button>
                ))}
              </div>
              <div role="group" aria-label="Göstergeler" className="flex max-w-full overflow-x-auto sm:flex-wrap">
                {TOGGLES.filter((x) => !x.futuresOnly || coin.market === "futures").map(({ key, label, color }) => (
                  <button
                    key={key}
                    aria-pressed={prefs[key]}
                    onClick={() => setSetting(key, !prefs[key])}
                    className="chip flex shrink-0 items-center gap-1.5 whitespace-nowrap"
                  >
                    {color && <span className="h-0.5 w-3" style={{ background: color, opacity: prefs[key] ? 1 : 0.4 }} />}
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <DrawingBar coinId={coin.id}>
              <button onClick={() => screenshotRef.current?.()} className="chip">
                Resim kaydet
              </button>
              <button aria-pressed={full} onClick={() => setFull(!full)} className="chip">
                {full ? "Tam ekrandan çık" : "Tam ekran"}
              </button>
            </DrawingBar>
            <div className={`flex ${full ? "min-h-80 flex-1" : ""}`}>
              <DrawingRail />
              <div className="relative flex min-w-0 flex-1">
                <Chart
                  key={tf}
                  coin={coin}
                  tf={tf}
                  toggles={prefs}
                  overlay={overlay}
                  screenshotRef={screenshotRef}
                  className={full ? "min-w-0 flex-1" : "h-[56vh] min-h-80 min-w-0 flex-1 lg:h-[680px]"}
                  onPrice={(p) => t && putTickers([[coin.id, { ...t, price: p }]])}
                />
                <DrawingOptions coin={coin} />
              </div>
            </div>
            <p className="border-t border-line px-3 py-2 text-xs text-muted">
              Veri: Binance {coin.market === "futures" ? "USDT-M vadeli" : "spot"} piyasası, canlı. Grafik aracı: TradingView
              Lightweight Charts. Saatler Türkiye saatidir.
            </p>
          </section>
          {coin.market === "futures" ? (
            <LiquidationPanel id={coin.id} />
          ) : (
            <Panel title="Canlı likidasyonlar">
              <Message>Bu spot paritenin vadeli piyasası yok, likidasyon verisi bulunmaz.</Message>
            </Panel>
          )}
          <NewsPanel base={coin.base} />
        </div>
        <div className="space-y-3">
          <ScorePanel coin={coin} tf={tf} entry={entry} />
          <LearnPanel key={`learn-${analysisTf}`} coin={coin} tf={analysisTf} />
          <ScorecardPanel coin={coin} />
          <JournalPanel coin={coin} />
          <LevelsPanel coin={coin} data={data} />
          <ZonesPanel coin={coin} bins={bins} current={t?.price ?? data?.price ?? 0} />
          <RiskPanel coin={coin} tf={analysisTf} current={t?.price} />
          <AlertsPanel coin={coin} current={t?.price} />
          <BacktestPanel key={analysisTf} coin={coin} tf={analysisTf} />
        </div>
      </div>
    </div>
  );
}

export function CoinPage({ id }: { id: string }) {
  const { byId, list, error } = useStore(coins);
  const coin = byId.get(id);
  if (coin) return <CoinView key={id} coin={coin} />;
  if (list.length)
    return <Message>{id} Binance USDT pariteleri arasında bulunamadı. Takip listesindeki “Coin ekle” ile arayabilirsin.</Message>;
  return <Message error={!!error}>{error ? `Coin listesi yüklenemedi: ${error} Yeniden deneniyor.` : "Yükleniyor…"}</Message>;
}
