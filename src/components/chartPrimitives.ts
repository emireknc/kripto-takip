import type {
  IChartApi,
  ISeriesApi,
  ISeriesPrimitive,
  IPrimitivePaneRenderer,
  SeriesAttachedParameter,
  Time,
} from "lightweight-charts";
import { timeToIndex } from "@/lib/drawings";
import type { Forecast } from "@/lib/forecast";
import type { Levels } from "@/lib/levels";
import type { LiqBin } from "@/lib/liquidation";
import type { Candle } from "@/lib/types";

export interface Overlay {
  levels: Levels | null;
  bins: LiqBin[] | null;
  forecast: Forecast | null;
}

/** Draws support/resistance bands and the liquidation density on the right edge. */
export class OverlayPrimitive implements ISeriesPrimitive<Time> {
  private data: Overlay = { levels: null, bins: null, forecast: null };
  private series: ISeriesApi<"Candlestick"> | null = null;
  private chart: IChartApi | null = null;
  private requestUpdate?: () => void;

  constructor(
    private candles: () => Candle[],
    private step: number,
  ) {}

  attached(p: SeriesAttachedParameter<Time>) {
    this.series = p.series as ISeriesApi<"Candlestick">;
    this.chart = p.chart as IChartApi;
    this.requestUpdate = p.requestUpdate;
  }

  detached() {
    this.series = null;
    this.chart = null;
  }

  setData(data: Overlay) {
    this.data = data;
    this.requestUpdate?.();
  }

  /** Keeps the forecast inside the visible price range. */
  autoscaleInfo() {
    const f = this.data.forecast;
    const all = f && [...f.low, ...f.high, ...(f.up ?? []), ...(f.down ?? [])];
    return all && { priceRange: { minValue: Math.min(...all), maxValue: Math.max(...all) } };
  }

  private paintForecast(ctx: CanvasRenderingContext2D, f: Forecast) {
    const time = this.chart?.timeScale();
    const x0 = time?.logicalToCoordinate(0 as never) ?? null;
    const x1 = time?.logicalToCoordinate(1 as never) ?? null;
    if (x0 === null || x1 === null) return;
    const start = timeToIndex(this.candles(), this.step, f.time);
    const trace = (values: number[]) =>
      [f.price, ...values].flatMap((p, h) => {
        const y = this.series?.priceToCoordinate(p) ?? null;
        return y === null ? [] : [{ x: x0 + (start + h) * (x1 - x0), y: y as number }];
      });
    const follow = (points: { x: number; y: number }[]) => points.forEach((p) => ctx.lineTo(p.x, p.y));

    ctx.save();
    ctx.beginPath();
    follow(trace(f.high));
    follow(trace(f.low).reverse());
    ctx.fillStyle = "rgba(141,153,171,0.16)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.font = "12px sans-serif";
    ctx.textAlign = "right";
    for (const [values, color, name, below] of [
      [f.up, "#2ebd85", `Yükselirse (${f.rose}/${f.matches})`, false],
      [f.down, "#f6465d", `Düşerse (${f.matches - f.rose}/${f.matches})`, true],
    ] as const) {
      if (!values) continue;
      const points = trace(values);
      ctx.beginPath();
      follow(points);
      ctx.strokeStyle = color;
      ctx.stroke();
      // Beside the range and away from the price tags on the right edge.
      const at = trace(below ? f.low : f.high)[Math.round(values.length * 0.55)];
      if (!at) continue;
      const y = at.y + (below ? 18 : -10);
      const w = ctx.measureText(name).width;
      ctx.fillStyle = "rgba(18,24,33,0.85)";
      ctx.fillRect(at.x - w - 4, y - 12, w + 8, 17);
      ctx.fillStyle = color;
      ctx.fillText(name, at.x, y);
    }
    ctx.restore();
  }

  paneViews() {
    const paths: IPrimitivePaneRenderer = {
      draw: (target) =>
        target.useMediaCoordinateSpace(({ context }) => {
          if (this.data.forecast) this.paintForecast(context, this.data.forecast);
        }),
    };
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) =>
        target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
          const y = (p: number) => this.series?.priceToCoordinate(p) ?? null;
          const band = (low: number, high: number, color: string) => {
            const a = y(high);
            const b = y(low);
            if (a === null || b === null) return;
            ctx.fillStyle = color;
            ctx.fillRect(0, a - 1, mediaSize.width, Math.max(2, b - a + 2));
          };
          this.data.levels?.supports.forEach((z) => band(z.low, z.high, "rgba(46,189,133,0.16)"));
          this.data.levels?.resistances.forEach((z) => band(z.low, z.high, "rgba(246,70,93,0.16)"));

          const bins = this.data.bins;
          if (!bins?.length) return;
          const max = Math.max(...bins.map((b) => b.long + b.short));
          const full = Math.min(130, mediaSize.width * 0.18);
          for (const b of bins) {
            const top = y(b.high);
            const bottom = y(b.low);
            if (top === null || bottom === null) continue;
            const w = ((b.long + b.short) / max) * full;
            ctx.fillStyle = b.long >= b.short ? "rgba(240,176,74,0.6)" : "rgba(110,168,254,0.6)";
            ctx.fillRect(mediaSize.width - w, top, w, Math.max(1, bottom - top - 1));
          }
        }),
    };
    return [
      { zOrder: () => "bottom" as const, renderer: () => renderer },
      { zOrder: () => "top" as const, renderer: () => paths },
    ];
  }
}
