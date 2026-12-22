import type {
  IChartApi,
  IPrimitivePaneRenderer,
  ISeriesApi,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time,
} from "lightweight-charts";
import {
  CLICKS,
  hits,
  indexToTime,
  LABEL,
  moveCorner,
  positionPoints,
  shapes,
  timeToIndex,
  type Drawing,
  type Point,
  type Shape,
  type View,
  type XY,
} from "@/lib/drawings";
import type { Candle } from "@/lib/types";
import { addDrawing, deleteDrawing, drawings, drawingsOf, drawingUi, setUi, undo, updateDrawing } from "@/state/drawings";

interface Setup {
  chart: IChartApi;
  series: ISeriesApi<"Candlestick">;
  box: HTMLElement;
  candles: () => Candle[];
  step: number;
  decimals: number;
  coinId: string;
}

/** Draws the saved drawings and turns pointer input into new or moved ones. */
export class DrawingLayer implements ISeriesPrimitive<Time> {
  private redraw: () => void = () => {};
  private stops: (() => void)[] = [];
  /** Drawing being placed or moved; saved when finished. */
  private draft: Drawing | null = null;
  private placing: { index: number; down: XY; brush: boolean } | null = null;
  private drag: { corner: number | null; from: XY; original: Drawing; moved: boolean } | null = null;
  /** A finger went down on something not selected yet: a tap selects, a swipe moves the chart. */
  private tap: { from: XY; id: string | null } | null = null;
  /** While true the chart does not see the mouse or touch. */
  private capture = false;

  constructor(private s: Setup) {
    s.series.attachPrimitive(this);
    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
      s.box.addEventListener(type, fn, { capture: true, passive: false });
      this.stops.push(() => s.box.removeEventListener(type, fn, { capture: true }));
    };
    on("pointerdown", (e) => this.down(e));
    on("pointermove", (e) => this.move(e));
    on("pointerup", (e) => this.up(e));
    on("pointercancel", () => this.cancel());
    const block = (e: Event) => {
      if (!this.capture) return;
      e.stopPropagation();
      if (e.type.startsWith("touch") && e.cancelable) e.preventDefault();
    };
    for (const type of ["mousedown", "touchstart", "touchmove", "touchend", "click", "dblclick"] as const) on(type, block);
    window.addEventListener("keydown", this.key);
    this.stops.push(
      () => window.removeEventListener("keydown", this.key),
      drawings.subscribe(() => this.redraw()),
      drawingUi.subscribe(() => {
        if (!drawingUi.get().tool && this.placing) {
          // Ending a wave early keeps the points placed so far.
          if (this.draft?.tool === "path") this.finish(true);
          else this.cancel();
        }
        this.redraw();
      }),
    );
  }

  destroy() {
    this.stops.forEach((f) => f());
    setUi({ tool: null, selected: null });
  }

  attached(p: SeriesAttachedParameter<Time>) {
    this.redraw = p.requestUpdate;
  }
  detached() {
    this.redraw = () => {};
  }

  // --- coordinates ---

  /** The library only converts whole candles, so the rest is interpolated. */
  private scale() {
    const time = this.s.chart.timeScale();
    const x0 = time.logicalToCoordinate(0 as never);
    const x1 = time.logicalToCoordinate(1 as never);
    return x0 === null || x1 === null || x0 === x1 ? null : { x0, bar: x1 - x0 };
  }

  private view(): View | null {
    const k = this.scale();
    const list = this.s.candles();
    if (!k || !list.length) return null;
    return {
      width: this.s.chart.timeScale().width(),
      height: this.s.chart.panes()[0].getHeight(),
      decimals: this.s.decimals,
      step: this.s.step,
      toXY: ({ t, p }) => {
        const y = this.s.series.priceToCoordinate(p);
        return y === null ? null : { x: k.x0 + timeToIndex(list, this.s.step, t) * k.bar, y };
      },
    };
  }

  private toPoint(at: XY, exact = false): Point | null {
    const k = this.scale();
    const raw = this.s.series.coordinateToPrice(at.y);
    if (!k || raw === null) return null;
    const list = this.s.candles();
    const index = (at.x - k.x0) / k.bar;
    const i = exact ? index : Math.round(index);
    let p = +(raw as number).toFixed(this.s.decimals);
    const candle = list[Math.round(index)];
    if (drawingUi.get().magnet && candle && !exact) {
      const near = [candle.open, candle.high, candle.low, candle.close]
        .map((v) => ({ v, d: Math.abs((this.s.series.priceToCoordinate(v) ?? Infinity) - at.y) }))
        .sort((a, b) => a.d - b.d)[0];
      if (near.d < 25) p = near.v;
    }
    return p > 0 ? { t: indexToTime(list, this.s.step, i), p } : null;
  }

  private at(e: PointerEvent): XY {
    const r = this.s.box.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  // --- input ---

  private find(at: XY, touch: boolean): { d: Drawing; corner: number | null } | null {
    const view = this.view();
    if (!view || drawingUi.get().hidden) return null;
    const near = touch ? 16 : 7;
    const list = drawingsOf(this.s.coinId);
    const selected = list.find((d) => d.id === drawingUi.get().selected);
    if (selected && selected.tool !== "brush") {
      const corner = selected.points.findIndex((p) => {
        const c = view.toXY(p);
        return c && Math.hypot(c.x - at.x, c.y - at.y) <= near + 3;
      });
      if (corner >= 0) return { d: selected, corner };
    }
    const d = list.findLast((x) => hits(x, view, at, near));
    return d ? { d, corner: null } : null;
  }

  private down(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0) return;
    const at = this.at(e);
    const view = this.view();
    const ui = drawingUi.get();
    this.capture = false;
    if (!view || at.x > view.width || at.y > view.height) return;

    if (ui.tool) {
      this.capture = true;
      if (this.placing && this.draft) {
        this.setCorner(this.placing.index, at);
        this.placing.down = at;
        this.next();
        return;
      }
      const p = this.toPoint(at, ui.tool === "brush");
      if (!p) return;
      const { tool, color, width } = ui;
      const id = crypto.randomUUID();
      if (tool === "long" || tool === "short") {
        this.draft = { id, tool, color, width, points: positionPoints(tool, p, this.s.step) };
        this.finish();
      } else if (CLICKS[tool] === 1) {
        this.draft = { id, tool, color, width, points: [p], ...(tool === "text" && { text: "Not" }) };
        this.finish();
      } else {
        this.draft = { id, tool, color, width, points: tool === "brush" ? [p] : [p, p] };
        this.placing = { index: 1, down: at, brush: tool === "brush" };
      }
      this.redraw();
      return;
    }

    const touch = e.pointerType === "touch";
    const hit = this.find(at, touch);
    this.tap = null;
    if (touch && (!hit || hit.d.id !== ui.selected)) {
      this.tap = { from: at, id: hit?.d.id ?? null };
      return;
    }
    setUi({ selected: hit?.d.id ?? null });
    if (!hit) return;
    this.capture = true;
    if (!hit.d.locked) this.drag = { corner: hit.corner, from: at, original: hit.d, moved: false };
  }

  private move(e: PointerEvent) {
    if (!e.isPrimary) return;
    const at = this.at(e);
    if (this.placing && this.draft) {
      if (this.placing.brush) {
        const p = this.toPoint(at, true);
        if (p) this.draft = { ...this.draft, points: [...this.draft.points, p] };
      } else this.setCorner(this.placing.index, at);
      this.redraw();
      return;
    }
    if (this.drag) {
      const { corner, from, original } = this.drag;
      if (!this.drag.moved && Math.hypot(at.x - from.x, at.y - from.y) < 3) return;
      const next = corner === null ? this.shifted(original, at.x - from.x, at.y - from.y) : null;
      const p = corner === null ? null : this.toPoint(at);
      if (next) this.draft = next;
      else if (corner !== null && p) this.draft = moveCorner(original, corner, p);
      this.drag.moved = true;
      this.redraw();
      return;
    }
    if (e.pointerType === "mouse" && e.buttons === 0)
      this.s.box.style.cursor = drawingUi.get().tool ? "crosshair" : this.find(at, false) ? "pointer" : "";
  }

  private up(e: PointerEvent) {
    if (!e.isPrimary) return;
    const at = this.at(e);
    if (this.tap) {
      if (Math.hypot(at.x - this.tap.from.x, at.y - this.tap.from.y) < 8) setUi({ selected: this.tap.id });
      this.tap = null;
    } else if (this.placing && this.draft) {
      // Pressing, dragging and releasing places the next point too.
      if (this.placing.brush) this.finish();
      else if (Math.hypot(at.x - this.placing.down.x, at.y - this.placing.down.y) > 8) this.next();
    } else if (this.drag) {
      const result = this.draft;
      this.draft = null;
      if (this.drag.moved && result) updateDrawing(this.s.coinId, result);
      this.drag = null;
    }
  }

  private key = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
    const { selected } = drawingUi.get();
    if (e.key === "Escape") {
      this.cancel();
      setUi({ tool: null, selected: null });
    } else if (e.key === "Enter" && this.placing && this.draft?.tool === "path") this.finish(true);
    else if ((e.key === "Delete" || e.key === "Backspace") && selected) deleteDrawing(this.s.coinId, selected);
    else if (e.key.toLowerCase() === "z" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      undo(this.s.coinId);
    }
  };

  private setCorner(index: number, at: XY) {
    const p = this.toPoint(at);
    if (p && this.draft) this.draft = { ...this.draft, points: this.draft.points.map((x, i) => (i === index ? p : x)) };
  }

  private next() {
    if (!this.draft || !this.placing) return;
    if (this.placing.index + 1 >= CLICKS[this.draft.tool]) return this.finish();
    this.placing.index++;
    this.draft = { ...this.draft, points: [...this.draft.points, this.draft.points[this.draft.points.length - 1]] };
    this.redraw();
  }

  /** `trim` drops the preview point that still follows the mouse. */
  private finish(trim = false) {
    const d = this.draft && trim ? { ...this.draft, points: this.draft.points.slice(0, -1) } : this.draft;
    this.draft = null;
    this.placing = null;
    const first = d?.points[0];
    // A second click on the same spot would leave an invisible drawing.
    const visible =
      d && first && (d.points.length === 1 ? d.tool !== "brush" : d.points.some((p) => p.t !== first.t || p.p !== first.p));
    if (visible) addDrawing(this.s.coinId, d);
    setUi({ tool: null, selected: visible ? d.id : null });
  }

  private cancel() {
    this.draft = null;
    this.placing = null;
    this.drag = null;
    this.tap = null;
    this.capture = false;
    this.redraw();
  }

  private shifted(d: Drawing, dx: number, dy: number): Drawing | null {
    const view = this.view();
    if (!view) return null;
    // Whole candles, or drawings would drift off the candle grid.
    const bar = this.scale()?.bar ?? 1;
    const step = d.tool === "brush" ? dx : Math.round(dx / bar) * bar;
    const points: Point[] = [];
    for (const p of d.points) {
      const c = view.toXY(p);
      const moved = c && this.toPoint({ x: c.x + step, y: c.y + dy }, true);
      if (!moved) return null;
      points.push(moved);
    }
    return { ...d, points };
  }

  // --- output ---

  paneViews() {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) =>
        target.useMediaCoordinateSpace(({ context: ctx }) => {
          const view = this.view();
          const ui = drawingUi.get();
          if (!view) return;
          const saved = ui.hidden ? [] : drawingsOf(this.s.coinId).map((d) => (d.id === this.draft?.id ? this.draft : d));
          const all = this.draft && this.placing ? [...saved, this.draft] : saved;
          for (const d of all) {
            shapes(d, view).forEach((s) => paint(ctx, s));
            if (d.id !== ui.selected || d.tool === "brush") continue;
            for (const p of d.points) {
              const c = view.toXY(p);
              if (!c) continue;
              ctx.beginPath();
              ctx.arc(c.x, c.y, 5, 0, 2 * Math.PI);
              ctx.fillStyle = "#0c1017";
              ctx.fill();
              ctx.lineWidth = 2;
              ctx.strokeStyle = d.locked ? "#8d99ab" : "#6ea8fe";
              ctx.stroke();
            }
          }
        }),
    };
    return [{ zOrder: () => "top" as const, renderer: () => renderer }];
  }
}

function paint(ctx: CanvasRenderingContext2D, s: Shape) {
  if (s.kind === "label") {
    ctx.font = `${LABEL.font}px system-ui, sans-serif`;
    const w = Math.max(...s.lines.map((l) => ctx.measureText(l).width)) + LABEL.pad * 2;
    const x = s.align === "center" ? s.at.x - w / 2 : s.at.x;
    ctx.fillStyle = "rgba(12,16,23,0.8)";
    ctx.fillRect(x, s.at.y, w, s.lines.length * LABEL.line + LABEL.pad);
    ctx.fillStyle = s.color;
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    s.lines.forEach((l, i) => ctx.fillText(l, x + LABEL.pad, s.at.y + LABEL.pad + i * LABEL.line));
    return;
  }
  ctx.beginPath();
  if (s.kind === "line") {
    ctx.moveTo(s.a.x, s.a.y);
    ctx.lineTo(s.b.x, s.b.y);
  } else s.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  if (s.kind === "area") {
    ctx.fillStyle = s.color;
    ctx.fill();
    return;
  }
  ctx.strokeStyle = s.color;
  ctx.lineWidth = s.width;
  ctx.setLineDash(s.kind === "line" && s.dash ? [5, 5] : []);
  ctx.stroke();
  ctx.setLineDash([]);
}
