"use client";

import {
  CandlestickSeries,
  ColorType,
  createChart,
  HistogramSeries,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useRef, useState, type RefObject } from "react";
import { FORECAST } from "@/config/analysis";
import { loadKlines } from "@/lib/binance/api";
import { FUTURES_MARKET, openStream, SPOT } from "@/lib/binance/ws";
import { bollinger, ema, macd, rsi, vwap } from "@/lib/indicators";
import { INTERVAL_MS, type Candle, type Coin, type Timeframe } from "@/lib/types";
import { untilDone } from "@/state/market";
import type { Settings } from "@/state/settings";
import { DrawingLayer } from "./drawingLayer";
import { OverlayPrimitive, type Overlay } from "./chartPrimitives";

const UP = "#2ebd85";
const DOWN = "#f6465d";
export const EMA_COLORS = { ema20: "#f0b04a", ema50: "#6ea8fe", ema200: "#c792ea" } as const;
export const BAND_COLOR = "#3fc1c9";
export const VWAP_COLOR = "#dde3ec";
const CANDLES = 1000;
const MAX_CANDLES = 12_000;

type Toggles = Pick<Settings, "ema20" | "ema50" | "ema200" | "rsi" | "macd" | "bollinger" | "vwap" | "logScale">;
type LineKey = "ema20" | "ema50" | "ema200" | "rsi" | "macdLine" | "macdSignal" | "bbUpper" | "bbMiddle" | "bbLower" | "vwap";

interface Parts {
  chart: IChartApi;
  candles: ISeriesApi<"Candlestick">;
  volume: ISeriesApi<"Histogram">;
  overlay: OverlayPrimitive;
  lines: Partial<Record<LineKey, ISeriesApi<"Line">>>;
  histogram?: ISeriesApi<"Histogram">;
  priceLines: IPriceLine[];
}

interface KlineMessage {
  k: { t: number; T: number; o: string; h: string; l: string; c: string; v: string };
}

/**
 * The chart library shows UTC. Turkey is UTC+3 all year, so intraday times are
 * shifted; daily candles keep their UTC date.
 */
const chartTime = (t: number, tf: Timeframe) => ((t + (tf === "1d" ? 0 : 10_800_000)) / 1000) as UTCTimestamp;

function computeLines(data: Candle[], on: Toggles): Partial<Record<LineKey | "histogram", number[]>> {
  const closes = data.map((c) => c.close);
  const m = on.macd ? macd(closes) : null;
  const bb = on.bollinger ? bollinger(closes) : null;
  return {
    ...(on.ema20 && { ema20: ema(closes, 20) }),
    ...(on.ema50 && { ema50: ema(closes, 50) }),
    ...(on.ema200 && { ema200: ema(closes, 200) }),
    ...(on.rsi && { rsi: rsi(closes) }),
    ...(bb && { bbUpper: bb.upper, bbMiddle: bb.middle, bbLower: bb.lower }),
    ...(on.vwap && { vwap: vwap(data) }),
    ...(m && { macdLine: m.line, macdSignal: m.signal, histogram: m.histogram }),
  };
}

export function Chart({
  coin,
  tf,
  toggles,
  overlay,
  onPrice,
  screenshotRef,
  className,
}: {
  coin: Coin;
  tf: Timeframe;
  toggles: Toggles;
  overlay: Overlay;
  onPrice: (p: number) => void;
  /** Filled with a function that saves the chart as an image. */
  screenshotRef: RefObject<(() => void) | null>;
  className: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const parts = useRef<Parts | null>(null);
  const data = useRef<Candle[]>([]);
  const togglesRef = useRef(toggles);
  const [state, setState] = useState<"loading" | "ready" | { error: string }>("loading");

  const draw = (onlyLast: boolean) => {
    const p = parts.current;
    const list = data.current;
    if (!p || !list.length) return;
    const from = onlyLast ? list.length - 1 : 0;
    const values = computeLines(list, togglesRef.current);
    const bar = (c: Candle) => ({ time: chartTime(c.time, tf), open: c.open, high: c.high, low: c.low, close: c.close });
    const vol = (c: Candle) => ({
      time: chartTime(c.time, tf),
      value: c.volume,
      color: c.close >= c.open ? "rgba(46,189,133,0.35)" : "rgba(246,70,93,0.35)",
    });
    const point = (v: number[], i: number) => {
      const time = chartTime(list[i].time, tf);
      return Number.isNaN(v[i]) ? { time } : { time, value: v[i] };
    };
    const hist = (v: number[], i: number) => ({
      ...point(v, i),
      color: v[i] >= 0 ? "rgba(46,189,133,0.6)" : "rgba(246,70,93,0.6)",
    });
    const indexes = list.map((_, i) => i).slice(from);
    if (onlyLast) {
      p.candles.update(bar(list[from]));
      p.volume.update(vol(list[from]));
    } else {
      p.candles.setData(list.map(bar));
      p.volume.setData(list.map(vol));
    }
    for (const [key, series] of Object.entries(p.lines) as [LineKey, ISeriesApi<"Line">][]) {
      const v = values[key];
      if (!v) continue;
      if (onlyLast) series.update(point(v, from));
      else series.setData(indexes.map((i) => point(v, i)));
    }
    if (p.histogram && values.histogram) {
      if (onlyLast) p.histogram.update(hist(values.histogram, from));
      else p.histogram.setData(indexes.map((i) => hist(values.histogram!, i)));
    }
  };
  const drawRef = useRef(draw);
  const onPriceRef = useRef(onPrice);
  useEffect(() => {
    drawRef.current = draw;
    onPriceRef.current = onPrice;
  });

  // Chart and main series. The parent remounts this component per coin and timeframe.
  useEffect(() => {
    const chart = createChart(box.current!, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "#121821" },
        textColor: "#8d99ab",
        panes: { separatorColor: "#242e3c", separatorHoverColor: "#1c2430" },
      },
      grid: { vertLines: { color: "#1a222d" }, horzLines: { color: "#1a222d" } },
      localization: { locale: "tr-TR" },
      timeScale: { timeVisible: tf !== "1d", secondsVisible: false, borderColor: "#242e3c", rightOffset: 8 },
      rightPriceScale: { borderColor: "#242e3c" },
      crosshair: { mode: 0 },
    });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: UP,
      downColor: DOWN,
      borderVisible: false,
      wickUpColor: UP,
      wickDownColor: DOWN,
      priceFormat: { type: "price", precision: coin.decimals, minMove: 1 / 10 ** coin.decimals },
    });
    const volume = chart.addSeries(HistogramSeries, {
      priceScaleId: "volume",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });
    const primitive = new OverlayPrimitive(() => data.current, INTERVAL_MS[tf]);
    candles.attachPrimitive(primitive);
    const layer = new DrawingLayer({
      chart,
      series: candles,
      box: box.current!,
      candles: () => data.current,
      step: INTERVAL_MS[tf],
      decimals: coin.decimals,
      coinId: coin.id,
    });
    screenshotRef.current = () => {
      const link = document.createElement("a");
      link.download = `${coin.id}-${tf}-${new Date().toISOString().slice(0, 16).replace(":", "")}.png`;
      link.href = chart.takeScreenshot(true).toDataURL("image/png");
      link.click();
    };
    parts.current = { chart, candles, volume, overlay: primitive, lines: {}, priceLines: [] };
    return () => {
      parts.current = null;
      screenshotRef.current = null;
      layer.destroy();
      chart.remove();
    };
  }, [coin, tf, screenshotRef]);

  // Indicators on and off.
  const { ema20, ema50, ema200, rsi: showRsi, macd: showMacd, bollinger: showBands, vwap: showVwap, logScale } = toggles;
  useEffect(() => {
    togglesRef.current = { ema20, ema50, ema200, rsi: showRsi, macd: showMacd, bollinger: showBands, vwap: showVwap, logScale };
    const p = parts.current;
    if (!p) return;
    const quiet = { lineWidth: 1 as const, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };
    if (ema20) p.lines.ema20 = p.chart.addSeries(LineSeries, { ...quiet, color: EMA_COLORS.ema20 });
    if (ema50) p.lines.ema50 = p.chart.addSeries(LineSeries, { ...quiet, color: EMA_COLORS.ema50 });
    if (ema200) p.lines.ema200 = p.chart.addSeries(LineSeries, { ...quiet, color: EMA_COLORS.ema200 });
    if (showBands)
      for (const key of ["bbUpper", "bbMiddle", "bbLower"] as const)
        p.lines[key] = p.chart.addSeries(LineSeries, {
          ...quiet,
          color: BAND_COLOR,
          lineStyle: key === "bbMiddle" ? LineStyle.Dotted : LineStyle.Solid,
        });
    if (showVwap && tf !== "1d")
      p.lines.vwap = p.chart.addSeries(LineSeries, { ...quiet, color: VWAP_COLOR, lineStyle: LineStyle.Dashed });
    // New panes copy this setting, so the log scale is set only after they exist.
    p.chart.priceScale("right").applyOptions({ mode: PriceScaleMode.Normal });
    if (showRsi) {
      const pane = p.chart.addPane();
      pane.setStretchFactor(0.25);
      const s = pane.addSeries(LineSeries, { ...quiet, color: "#c792ea", lastValueVisible: true, title: "RSI" });
      for (const v of [70, 30])
        s.createPriceLine({
          price: v,
          color: "#4a5668",
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: false,
          title: "",
        });
      p.lines.rsi = s;
    }
    if (showMacd) {
      const pane = p.chart.addPane();
      pane.setStretchFactor(0.25);
      const priceFormat = { type: "price" as const, precision: coin.decimals + 1, minMove: 1 / 10 ** (coin.decimals + 1) };
      p.histogram = pane.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false, priceFormat });
      p.lines.macdLine = pane.addSeries(LineSeries, { ...quiet, color: "#6ea8fe", title: "MACD", priceFormat });
      p.lines.macdSignal = pane.addSeries(LineSeries, { ...quiet, color: "#f0b04a", priceFormat });
    }
    p.chart.panes()[0].setStretchFactor(1);
    if (logScale) p.chart.priceScale("right").applyOptions({ mode: PriceScaleMode.Logarithmic });
    drawRef.current(false);
    return () => {
      if (parts.current !== p) return; // chart already removed
      for (const s of Object.values(p.lines)) p.chart.removeSeries(s);
      if (p.histogram) p.chart.removeSeries(p.histogram);
      p.lines = {};
      p.histogram = undefined;
      while (p.chart.panes().length > 1) p.chart.removePane(1);
    };
  }, [coin, tf, ema20, ema50, ema200, showRsi, showMacd, showBands, showVwap, logScale]);

  // History, then live updates.
  useEffect(() => {
    let stopped = false;
    let stopLoad = () => {};
    data.current = [];
    const reload = () => {
      stopLoad();
      stopLoad = untilDone(
        async () => {
          const rows = await loadKlines(coin, tf, CANDLES);
          if (stopped) return;
          const first = !data.current.length;
          // Live candles may have moved on while the request was running.
          const newer = data.current.filter((c) => c.time > (rows.at(-1)?.time ?? 0));
          const older = data.current.filter((c) => c.time < (rows[0]?.time ?? 0));
          data.current = [...older, ...rows, ...newer];
          drawRef.current(false);
          if (first)
            parts.current?.chart.timeScale().setVisibleLogicalRange({
              from: rows.length - Math.min(140, (box.current?.clientWidth ?? 800) / 7),
              to: rows.length + 8,
            });
          if (rows.length) onPriceRef.current(rows[rows.length - 1].close);
          setState("ready");
        },
        (error) => !stopped && setState({ error }),
      );
    };
    reload();

    // Older candles when the visitor scrolls near the left edge.
    let loadingOlder = false;
    let noMore = false;
    const timeScale = parts.current!.chart.timeScale();
    const onRange = async (range: { from: number } | null) => {
      const first = data.current[0];
      if (!range || range.from > 30 || !first || loadingOlder || noMore || data.current.length >= MAX_CANDLES) return;
      loadingOlder = true;
      try {
        const rows = await loadKlines(coin, tf, CANDLES, first.time - 1);
        if (stopped) return;
        noMore = rows.length < CANDLES;
        // A reload may have replaced the list while this was running.
        if (rows.length && data.current[0]?.time === first.time) {
          data.current = [...rows, ...data.current];
          drawRef.current(false);
        }
      } catch {
        // Tried again on the next scroll.
      } finally {
        loadingOlder = false;
      }
    };
    timeScale.subscribeVisibleLogicalRangeChange(onRange);
    const futures = coin.market === "futures";
    const close = openStream({
      name: "Grafik",
      base: futures ? FUTURES_MARKET : SPOT,
      streams: [`${encodeURIComponent(coin.id.toLowerCase())}@kline_${tf}`],
      staleMs: futures ? 120_000 : 300_000,
      onReconnect: reload,
      onMessage(raw) {
        const { k } = raw as KlineMessage;
        const c: Candle = { time: k.t, closeTime: k.T, open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v };
        onPriceRef.current(c.close);
        const list = data.current;
        const last = list.at(-1);
        if (!last || c.time < last.time) return;
        if (c.time > last.time + INTERVAL_MS[tf]) return reload();
        if (c.time === last.time) list[list.length - 1] = c;
        else list.push(c);
        drawRef.current(true);
      },
    });
    return () => {
      stopped = true;
      stopLoad();
      close();
      if (parts.current) timeScale.unsubscribeVisibleLogicalRangeChange(onRange);
    };
  }, [coin, tf]);

  // Room on the right for the forecast, unless the visitor is looking at the past.
  const showForecast = !!overlay.forecast;
  useEffect(() => {
    const time = parts.current?.chart.timeScale();
    const range = time?.getVisibleLogicalRange();
    if (!time || state !== "ready") return;
    const room = showForecast ? FORECAST.horizon + 3 : 8;
    const atEnd = time.scrollPosition() >= 0;
    if (atEnd && range) time.setVisibleLogicalRange({ from: range.from, to: data.current.length + room });
    else time.applyOptions({ rightOffset: room });
  }, [showForecast, state]);

  // Support/resistance, liquidation density and forecast.
  useEffect(() => {
    const p = parts.current;
    if (!p) return;
    p.overlay.setData(overlay);
    p.priceLines.forEach((l) => p.candles.removePriceLine(l));
    const line = (price: number, title: string, color: string) =>
      p.candles.createPriceLine({ price, title, color, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true });
    p.priceLines = [
      ...(overlay.levels?.supports.map((z, i) => line(z.mid, `Destek ${i + 1}`, UP)) ?? []),
      ...(overlay.levels?.resistances.map((z, i) => line(z.mid, `Direnç ${i + 1}`, DOWN)) ?? []),
    ];
  }, [overlay, coin, tf]);

  return (
    <div className={`relative ${className}`}>
      <div ref={box} className="absolute inset-0" />
      {state !== "ready" && (
        <div
          role="status"
          className="absolute inset-0 z-10 flex items-center justify-center bg-panel/80 p-4 text-center text-sm text-muted"
        >
          {state === "loading" ? "Grafik yükleniyor…" : `Grafik verisi yüklenemedi: ${state.error} Yeniden deneniyor.`}
        </div>
      )}
    </div>
  );
}
