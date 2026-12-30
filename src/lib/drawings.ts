import { say } from "./lang";
import { price as money } from "./format";
import type { Candle } from "./types";

/** A corner of a drawing, tied to time and price so it fits every timeframe. */
export interface Point {
  /** ms since epoch */
  t: number;
  p: number;
}

export type Tool =
  | "trend"
  | "ray"
  | "extended"
  | "arrow"
  | "hline"
  | "hray"
  | "vline"
  | "channel"
  | "pitchfork"
  | "fib"
  | "fibext"
  | "long"
  | "short"
  | "measure"
  | "rect"
  | "ellipse"
  | "path"
  | "brush"
  | "text";

export interface Drawing {
  id: string;
  tool: Tool;
  points: Point[];
  color: string;
  width: number;
  text?: string;
  locked?: boolean;
}

/** Points the user places. Position tools get their other corners automatically. */
export const CLICKS: Record<Tool, number> = {
  trend: 2,
  ray: 2,
  extended: 2,
  arrow: 2,
  hline: 1,
  hray: 1,
  vline: 1,
  channel: 3,
  pitchfork: 3,
  fib: 2,
  fibext: 3,
  long: 1,
  short: 1,
  measure: 2,
  rect: 2,
  ellipse: 2,
  path: 6,
  brush: 0,
  text: 1,
};

const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.618];
const FIB_EXT = [0, 0.382, 0.618, 1, 1.272, 1.618, 2, 2.618];
const FIB_COLORS = ["#8d99ab", "#f6465d", "#f0b04a", "#2ebd85", "#3fc1c9", "#6ea8fe", "#8d99ab", "#c792ea", "#f6465d"];

export interface XY {
  x: number;
  y: number;
}

/** Drawn on the canvas and used for hit testing, so both always agree. */
export type Shape =
  | { kind: "line"; a: XY; b: XY; color: string; width: number; dash?: boolean }
  | { kind: "area"; points: XY[]; color: string }
  | { kind: "curve"; points: XY[]; color: string; width: number }
  | { kind: "label"; at: XY; lines: string[]; color: string; align?: "left" | "center" };

export interface View {
  toXY: (p: Point) => XY | null;
  width: number;
  height: number;
  decimals: number;
  /** Candle length, ms. */
  step: number;
}

/** Candle position of a time, fractional, extrapolated past both ends. */
export function timeToIndex(candles: Candle[], step: number, t: number): number {
  const n = candles.length;
  if (!n) return 0;
  if (t <= candles[0].time) return (t - candles[0].time) / step;
  if (t >= candles[n - 1].time) return n - 1 + (t - candles[n - 1].time) / step;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (candles[mid].time <= t) lo = mid;
    else hi = mid;
  }
  return lo + Math.min(1, (t - candles[lo].time) / step);
}

export function indexToTime(candles: Candle[], step: number, index: number): number {
  const n = candles.length;
  if (!n) return 0;
  if (index <= 0) return candles[0].time + index * step;
  if (index >= n - 1) return candles[n - 1].time + (index - n + 1) * step;
  const i = Math.floor(index);
  return candles[i].time + (index - i) * step;
}

export function duration(ms: number): string {
  const m = Math.round(Math.abs(ms) / 60_000);
  const d = Math.floor(m / 1440);
  const h = Math.floor(m / 60) % 24;
  return (
    [d && say(`${d} gün`, `${d} d`), h && say(`${h} sa`, `${h} h`), m % 60 && say(`${m % 60} dk`, `${m % 60} min`)]
      .filter(Boolean)
      .join(" ") || say("0 dk", "0 min")
  );
}

const pct = (v: number) => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(2)}%`;
const alpha = (hex: string, a: number) =>
  hex +
  Math.round(a * 255)
    .toString(16)
    .padStart(2, "0");

/** Continues the line a→b past b until it is certainly outside the view. */
function beyond(a: XY, b: XY, view: View): XY {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return b;
  const reach = view.width + view.height + Math.abs(a.x) + Math.abs(a.y) + Math.abs(b.x) + Math.abs(b.y);
  return { x: a.x + (dx / len) * reach, y: a.y + (dy / len) * reach };
}

export function shapes(d: Drawing, view: View): Shape[] {
  const xy = d.points.map(view.toXY);
  if (!xy.length || xy.some((p) => !p)) return [];
  const [A, B, C] = xy as XY[];
  const [a, b, c] = d.points;
  const { color, width } = d;
  const line = (from: XY, to: XY, extra: { color?: string; dash?: boolean } = {}): Shape => ({
    kind: "line",
    a: from,
    b: to,
    color,
    width,
    ...extra,
  });
  const label = (at: XY, lines: string[], labelColor = color, align?: "center"): Shape => ({
    kind: "label",
    at,
    lines,
    color: labelColor,
    align,
  });
  const f = (p: number) => money(p, view.decimals);

  switch (d.tool) {
    case "trend":
      return [line(A, B)];
    case "ray":
      return [line(A, beyond(A, B, view))];
    case "extended":
      return [line(beyond(B, A, view), beyond(A, B, view))];
    case "arrow": {
      const angle = Math.atan2(B.y - A.y, B.x - A.x);
      const wing = (turn: number) => ({ x: B.x - 12 * Math.cos(angle + turn), y: B.y - 12 * Math.sin(angle + turn) });
      return [line(A, B), line(B, wing(0.45)), line(B, wing(-0.45))];
    }
    case "hline":
      return [line({ x: 0, y: A.y }, { x: view.width, y: A.y }), label({ x: 6, y: A.y - 20 }, [f(a.p)])];
    case "hray":
      return [line(A, { x: view.width, y: A.y }), label({ x: A.x + 4, y: A.y - 20 }, [f(a.p)])];
    case "vline":
      return [line({ x: A.x, y: 0 }, { x: A.x, y: view.height })];
    case "channel": {
      if (!C) return [line(A, B)];
      // Offset in price at C's time, so the channel stays parallel on every timeframe.
      const slope = b.t === a.t ? 0 : (b.p - a.p) / (b.t - a.t);
      const offset = c.p - (a.p + slope * (c.t - a.t));
      const shift = (p: Point, k: number) => view.toXY({ t: p.t, p: p.p + offset * k });
      const [A2, B2, M1, M2] = [shift(a, 1), shift(b, 1), shift(a, 0.5), shift(b, 0.5)];
      if (!A2 || !B2 || !M1 || !M2) return [line(A, B)];
      return [
        { kind: "area", points: [A, B, B2, A2], color: alpha(color, 0.1) },
        line(A, B),
        line(A2, B2),
        line(M1, M2, { dash: true }),
      ];
    }
    case "pitchfork": {
      if (!C) return [line(A, B)];
      const M = { x: (B.x + C.x) / 2, y: (B.y + C.y) / 2 };
      const from = (p: XY) => line(p, beyond(p, { x: p.x + M.x - A.x, y: p.y + M.y - A.y }, view));
      return [line(A, beyond(A, M, view)), from(B), from(C), line(B, C, { dash: true })];
    }
    case "fib":
    case "fibext": {
      const extension = d.tool === "fibext";
      if (extension && !C) return [line(A, B)];
      const left = extension ? C.x : Math.min(A.x, B.x);
      const right = extension ? C.x + Math.max(120, Math.abs(B.x - A.x)) : Math.max(A.x, B.x, left + 60);
      const out: Shape[] = [line(A, B, { dash: true })];
      if (extension) out.push(line(B, C, { dash: true }));
      (extension ? FIB_EXT : FIB).forEach((level, i) => {
        const p = extension ? c.p + (b.p - a.p) * level : b.p + (a.p - b.p) * level;
        const at = view.toXY({ t: a.t, p });
        if (!at || p <= 0) return;
        const lineColor = FIB_COLORS[i % FIB_COLORS.length];
        out.push(line({ x: left, y: at.y }, { x: right, y: at.y }, { color: lineColor }));
        out.push(label({ x: left + 2, y: at.y - 17 }, [`${level}  ${f(p)}`], lineColor));
      });
      return out;
    }
    case "long":
    case "short": {
      if (!B || !C) return [];
      const dir = d.tool === "long" ? 1 : -1;
      const x1 = Math.min(A.x, B.x);
      const x2 = Math.max(A.x, B.x);
      const box = (y1: number, y2: number, fill: string): Shape => ({
        kind: "area",
        points: [
          { x: x1, y: y1 },
          { x: x2, y: y1 },
          { x: x2, y: y2 },
          { x: x1, y: y2 },
        ],
        color: fill,
      });
      const h = (y: number, lineColor: string) => line({ x: x1, y }, { x: x2, y }, { color: lineColor });
      const gain = dir * (b.p / a.p - 1);
      const loss = dir * (c.p / a.p - 1);
      const ratio = loss < 0 && gain > 0 ? (gain / -loss).toFixed(2) : "—";
      const up = B.y < C.y;
      return [
        box(A.y, B.y, "#2ebd8526"),
        box(A.y, C.y, "#f6465d26"),
        h(A.y, "#dde3ec"),
        h(B.y, "#2ebd85"),
        h(C.y, "#f6465d"),
        label({ x: (x1 + x2) / 2, y: B.y + (up ? -20 : 4) }, [`Hedef ${f(b.p)} (${pct(gain)})`], "#2ebd85", "center"),
        label({ x: (x1 + x2) / 2, y: C.y + (up ? 4 : -20) }, [`Stop ${f(c.p)} (${pct(loss)})`], "#f6465d", "center"),
        label({ x: (x1 + x2) / 2, y: A.y - 8 }, [`${dir > 0 ? "Long" : "Short"} ${f(a.p)}  R/K ${ratio}`], "#dde3ec", "center"),
      ];
    }
    case "measure": {
      const tone = b.p >= a.p ? "#2ebd85" : "#f6465d";
      const corners = [A, { x: B.x, y: A.y }, B, { x: A.x, y: B.y }];
      const mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
      const bars = Math.round((b.t - a.t) / view.step);
      const diff = b.p - a.p;
      return [
        { kind: "area", points: corners, color: alpha(tone, 0.14) },
        line({ x: mid.x, y: A.y }, { x: mid.x, y: B.y }, { color: tone }),
        line({ x: A.x, y: mid.y }, { x: B.x, y: mid.y }, { color: tone }),
        label(
          { x: mid.x, y: B.y + (b.p >= a.p ? -36 : 6) },
          [`${diff < 0 ? "-" : "+"}${f(Math.abs(diff))} (${pct(b.p / a.p - 1)})`, `${bars} mum, ${duration(b.t - a.t)}`],
          tone,
          "center",
        ),
      ];
    }
    case "rect": {
      const corners = [A, { x: B.x, y: A.y }, B, { x: A.x, y: B.y }];
      return [
        { kind: "area", points: corners, color: alpha(color, 0.12) },
        ...corners.map((p, i) => line(p, corners[(i + 1) % 4])),
      ];
    }
    case "ellipse": {
      const mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
      const rx = Math.abs(B.x - A.x) / 2;
      const ry = Math.abs(B.y - A.y) / 2;
      const ring = Array.from({ length: 49 }, (_, i) => ({
        x: mid.x + rx * Math.cos((i / 48) * 2 * Math.PI),
        y: mid.y + ry * Math.sin((i / 48) * 2 * Math.PI),
      }));
      return [
        { kind: "area", points: ring, color: alpha(color, 0.12) },
        { kind: "curve", points: ring, color, width },
      ];
    }
    case "path":
      return [
        { kind: "curve", points: xy as XY[], color, width },
        ...(xy as XY[]).map((p, i) => label({ x: p.x, y: p.y + (i % 2 ? -22 : 6) }, [String(i)], color, "center")),
      ];
    case "brush":
      return [{ kind: "curve", points: xy as XY[], color, width }];
    case "text":
      return [label(A, (d.text || "Not").split("\n"))];
  }
}

export const LABEL = { font: 12, line: 15, pad: 3 };

/** Approximate box; close enough for hit testing without a canvas. */
export function labelBox(s: Extract<Shape, { kind: "label" }>) {
  const w = Math.max(...s.lines.map((l) => l.length)) * LABEL.font * 0.56 + LABEL.pad * 2;
  const x = s.align === "center" ? s.at.x - w / 2 : s.at.x;
  return { x, y: s.at.y, w, h: s.lines.length * LABEL.line + LABEL.pad };
}

function distance(p: XY, a: XY, b: XY): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const k = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy);
}

/** Areas are not clickable, so the chart can still be moved through them. */
export function hits(d: Drawing, view: View, at: XY, tolerance: number): boolean {
  return shapes(d, view).some((s) => {
    if (s.kind === "line") return distance(at, s.a, s.b) <= tolerance;
    if (s.kind === "curve") return s.points.some((p, i) => i > 0 && distance(at, s.points[i - 1], p) <= tolerance);
    if (s.kind === "label") {
      const b = labelBox(s);
      return at.x >= b.x && at.x <= b.x + b.w && at.y >= b.y && at.y <= b.y + b.h;
    }
    return false;
  });
}

/** Moves one corner; position boxes keep target and stop on the same edge. */
export function moveCorner(d: Drawing, index: number, to: Point): Drawing {
  const points = d.points.map((p, i) => (i === index ? to : p));
  if ((d.tool === "long" || d.tool === "short") && index > 0) {
    const other = index === 1 ? 2 : 1;
    points[other] = { ...points[other], t: to.t };
  }
  return { ...d, points };
}

/** Default target and stop: 2% and 1% from entry, 20 candles wide. */
export function positionPoints(tool: "long" | "short", entry: Point, step: number): Point[] {
  const dir = tool === "long" ? 1 : -1;
  const t = entry.t + 20 * step;
  return [entry, { t, p: entry.p * (1 + 0.02 * dir) }, { t, p: entry.p * (1 - 0.01 * dir) }];
}
