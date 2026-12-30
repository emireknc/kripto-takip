import type { AnalysisTimeframe } from "./analysis";
import { parseLines, UUID, type Line } from "./journal";
import type { Lang } from "./lang";
import { WANTS, type Want } from "./scan";
import type { Coin, Side } from "./types";

/** The only page that may talk to the extension panel. */
export const COINGLASS = "https://www.coinglass.com";

/** What only the installed extension knows. */
export interface Install {
  version: string;
  /** Installed from a store, which updates it by itself. */
  store: boolean;
  code: string;
}

export interface ChartState {
  /** The small card beside the pointer, or everything. Versions before 1.4.0 only had the latter. */
  view: "mini" | "full";
  status: "ok" | "loading" | "unreadable" | "old";
  exchange: string;
  symbol: string;
  base: string;
  interval: string;
  position: { side: Side; entry: number; target: number; stop: number } | null;
  tools: string[];
  lines: Line[];
  /** Coins the visitor follows on CoinGlass, by their short name; null for copies that do not send it. */
  list: string[] | null;
  /** Which coins they want suggested. */
  wants: Want[];
  /** Turkish for copies that do not send it. */
  lang: Lang;
}

const text = (v: unknown) => (typeof v === "string" ? v.slice(0, 40) : "");

/** Reads the journal code; versions before 2.0.0 sent it along with the chart. */
export function parseInstall(raw: unknown): Install | null {
  const s = raw as Record<string, unknown> | null;
  if (!s || typeof s !== "object" || (s.type !== "code" && s.type !== "state")) return null;
  if (typeof s.code !== "string" || !UUID.test(s.code)) return null;
  return { version: text(s.version), store: s.store === true, code: s.code };
}

/** Checks a message about the chart; null when it is something else. */
export function parseState(raw: unknown): ChartState | null {
  if (!raw || typeof raw !== "object" || (raw as { type?: unknown }).type !== "state") return null;
  const s = raw as Record<string, unknown>;
  const status = (["ok", "loading", "unreadable", "old"] as const).find((x) => x === s.status);
  if (!status) return null;
  const p = s.position as ChartState["position"];
  const good =
    p &&
    (p.side === "long" || p.side === "short") &&
    [p.entry, p.target, p.stop].every((v) => typeof v === "number" && Number.isFinite(v) && v > 0);
  return {
    view: s.view === "mini" ? "mini" : "full",
    status,
    exchange: text(s.exchange),
    symbol: text(s.symbol),
    base: text(s.base),
    interval: text(s.interval),
    lang: s.lang === "en" ? "en" : "tr",
    position: good ? { side: p.side, entry: p.entry, target: p.target, stop: p.stop } : null,
    tools: Array.isArray(s.tools) ? s.tools.filter((t): t is string => typeof t === "string" && /^\w{1,40}$/.test(t)) : [],
    lines: parseLines(s.lines),
    list: Array.isArray(s.list) ? s.list.filter((b): b is string => typeof b === "string" && /^[A-Z0-9]{1,20}$/.test(b)).slice(0, 50) : null,
    wants: Array.isArray(s.wants) ? WANTS.filter((w) => (s.wants as unknown[]).includes(w)) : [...WANTS],
  };
}

/** The Binance pair for the chart: the same one, or that coin's USDT pair when the chart shows another exchange. */
export const coinFor = (s: ChartState, byId: Map<string, Coin>): Coin | undefined =>
  (s.exchange === "Binance" ? byId.get(s.symbol) : undefined) ?? byId.get(`${s.base}USDT`);

/** The nearest timeframe the site has learned. */
export function timeframeFor(interval: string): AnalysisTimeframe {
  const [, unit, n] = /^([mhdw])(\d+)$/.exec(interval) ?? [];
  const minutes = +(n ?? 15) * ({ m: 1, h: 60, d: 1440, w: 10080 }[unit ?? "m"] ?? 1);
  return minutes <= 5 ? "5m" : minutes <= 30 ? "15m" : minutes <= 120 ? "1h" : minutes < 1440 ? "4h" : "1d";
}
