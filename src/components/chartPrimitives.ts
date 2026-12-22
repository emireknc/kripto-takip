import type {
  IChartApi,
  ISeriesApi,
  ISeriesPrimitive,
  IPrimitivePaneRenderer,
  SeriesAttachedParameter,
  Time,
} from "lightweight-charts";
import type { Levels } from "@/lib/levels";
import type { LiqBin } from "@/lib/liquidation";

export interface Overlay {
  levels: Levels | null;
  bins: LiqBin[] | null;
}

/** Draws support/resistance bands and the liquidation density on the right edge. */
export class OverlayPrimitive implements ISeriesPrimitive<Time> {
  private data: Overlay = { levels: null, bins: null };
  private series: ISeriesApi<"Candlestick"> | null = null;
  private chart: IChartApi | null = null;
  private requestUpdate?: () => void;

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

  paneViews() {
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
    return [{ zOrder: () => "bottom" as const, renderer: () => renderer }];
  }
}
