import { language, say } from "./lang";
import { TAKER_FEE } from "@/config/analysis";
import type { Sentiment } from "./news/types";
import type { Candle, Direction, Market, Side } from "./types";

/** Another drawing on the chart, e.g. a trend line. */
export interface Line {
  type: string;
  points: { time: number; price: number }[];
}

/** What cannot be found out later. Kept for learning from the trades; only the server needs it. */
export interface Context {
  tf?: string;
  leverage?: number;
  lines?: Line[];
  /** Densest estimated liquidation zones, USDT. */
  zones?: { price: number; long: number; short: number }[];
}

export const MOST_LINES = { lines: 20, points: 10 };

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Keeps well-formed drawings and drops the rest. */
export function parseLines(raw: unknown): Line[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MOST_LINES.lines).flatMap((l) => {
    if (!l || typeof l.type !== "string" || !/^\w{1,40}$/.test(l.type) || !Array.isArray(l.points)) return [];
    const points = (l.points as Line["points"])
      .slice(0, MOST_LINES.points)
      .flatMap((p) => (isNumber(p?.time) && isNumber(p?.price) ? [{ time: p.time, price: p.price }] : []));
    return points.length ? [{ type: l.type, points }] : [];
  });
}

function parseContext(raw: unknown): Context | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const c = raw as Context;
  const zones = (Array.isArray(c.zones) ? c.zones : [])
    .slice(0, 10)
    .flatMap((z) => ([z?.price, z?.long, z?.short].every(isNumber) ? [{ price: z.price, long: z.long, short: z.short }] : []));
  return {
    ...(typeof c.tf === "string" && /^\w{1,5}$/.test(c.tf) && { tf: c.tf }),
    ...(isNumber(c.leverage) && { leverage: c.leverage }),
    lines: parseLines(c.lines),
    zones,
  };
}

/** A trade the visitor wrote down, frozen at that moment. */
export interface Trade {
  id: string;
  coinId: string;
  /** Missing on trades from before this was stored; those are futures or found through the coin list. */
  market?: Market;
  base: string;
  decimals: number;
  side: Side;
  entry: number;
  target: number;
  stop: number;
  /** Estimated liquidation price; set only when the price gets there before the stop. */
  liquidation?: number;
  added: number;
  /** What the site said when the trade was added; null when unknown. */
  score: number | null;
  direction: Direction | null;
  news: Sentiment | null;
  status: "waiting" | "open" | "target" | "stop" | "liquidated" | "manual";
  filled?: number;
  closed?: number;
  exit?: number;
  /** When the visitor typed the exit price. It outranks what the site worked out itself. */
  edited?: number;
  /** Kinds of other drawings on the CoinGlass chart when the trade was added. */
  tools?: string[];
  /** Dropped from the browser once the server has it. */
  context?: Context;
  /** Candles before this time have been checked. */
  checked: number;
}

export const isDone = (t: Trade) => t.status !== "waiting" && t.status !== "open";

/** Whether the same position is already being followed. */
export const isFollowed = (trades: Trade[], p: Pick<Trade, "coinId" | "side" | "entry" | "target" | "stop">) =>
  trades.some(
    (t) =>
      !isDone(t) && t.coinId === p.coinId && t.side === p.side && t.entry === p.entry && t.target === p.target && t.stop === p.stop,
  );

export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The further version of the same trade; `a` when they are equal. */
export function newer(a: Trade, b: Trade): Trade {
  if ((a.edited ?? 0) !== (b.edited ?? 0)) return (b.edited ?? 0) > (a.edited ?? 0) ? b : a;
  if (isDone(a) !== isDone(b)) return isDone(a) ? a : b;
  if (isDone(a)) return (b.closed ?? Infinity) < (a.closed ?? Infinity) ? b : a;
  return b.checked > a.checked ? b : a;
}

/** Checks a trade that came from outside and keeps only known fields; null when something is wrong. */
export function parseTrade(raw: unknown): Trade | null {
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Trade;
  const number = isNumber;
  const maybe = (v: unknown) => v === undefined || number(v);
  const ok =
    typeof t.id === "string" &&
    UUID.test(t.id) &&
    typeof t.coinId === "string" &&
    /^[\p{L}\p{N}]{1,30}$/u.test(t.coinId) &&
    typeof t.base === "string" &&
    t.base.length <= 30 &&
    (t.market === undefined || t.market === "futures" || t.market === "spot") &&
    Number.isInteger(t.decimals) &&
    t.decimals >= 0 &&
    t.decimals <= 12 &&
    (t.side === "long" || t.side === "short") &&
    [t.entry, t.target, t.stop].every((v) => number(v) && v > 0) &&
    [t.added, t.checked].every(number) &&
    (t.score === null || number(t.score)) &&
    [null, "long", "short", "neutral"].includes(t.direction) &&
    [null, "up", "down", "neutral"].includes(t.news) &&
    ["waiting", "open", "target", "stop", "liquidated", "manual"].includes(t.status) &&
    [t.filled, t.closed, t.edited].every(maybe) &&
    [t.exit, t.liquidation].every((v) => v === undefined || (number(v) && v > 0)) &&
    (t.tools === undefined || (Array.isArray(t.tools) && t.tools.length <= 20 && t.tools.every((x) => /^\w{1,40}$/.test(x))));
  if (!ok) return null;
  const { id, coinId, base, market, decimals, side, entry, target, stop, added, score, direction, news } = t;
  const { status, filled, closed, exit, checked, tools, liquidation, edited } = t;
  const context = parseContext(t.context);
  return {
    ...{ id, coinId, base, market, decimals, side, entry, target, stop, added, score, direction, news },
    ...{ status, filled, closed, exit, checked, tools },
    ...(liquidation !== undefined && { liquidation }),
    ...(edited !== undefined && { edited }),
    ...(context && { context }),
  };
}

/** Why a trade cannot be written down; null when it is fine. */
export function problem(side: Side, entry: number, target: number, stop: number): string | null {
  const dir = side === "long" ? 1 : -1;
  if (dir * (target - entry) <= 0) return say("Hedef, girişin yanlış tarafında.", "The target is on the wrong side of the entry.");
  if (dir * (entry - stop) <= 0) return say("Stop, girişin yanlış tarafında.", "The stop is on the wrong side of the entry.");
  return null;
}

/**
 * Why a position cannot count as open now; null when it can. With the
 * price already past the target or the stop it would end at once, with a false result.
 */
export function alreadyOver(side: Side, target: number, stop: number, last: number, liquidation?: number): string | null {
  const dir = side === "long" ? 1 : -1;
  if (dir * (last - target) >= 0) return say("Fiyat hedefi zaten geçmiş, bu işlem açık sayılamaz. Fiyatları kontrol et.", "The price is already past the target, so this trade cannot count as open. Check the prices.");
  if (liquidation !== undefined && dir * (last - liquidation) <= 0)
    return say("Fiyat tahmini likidasyonu zaten geçmiş, bu işlem açık sayılamaz. Fiyatları ve kaldıracı kontrol et.", "The price is already past the estimated liquidation, so this trade cannot count as open. Check the prices and the leverage.");
  if (dir * (last - stop) <= 0) return say("Fiyat stopu zaten geçmiş, bu işlem açık sayılamaz. Fiyatları kontrol et.", "The price is already past the stop, so this trade cannot count as open. Check the prices.");
  return null;
}

/** Why a typed exit price cannot be right; null when it can. */
export function wrongExit(entry: number, exit: number): string | null {
  if (!(exit > 0)) return say("Çıkış fiyatını yaz.", "Type the exit price.");
  return exit > entry * 2 || exit < entry / 2 ? say("Bu fiyat girişten çok uzak, kontrol et.", "This price is very far from the entry, check it.") : null;
}

/** Where the position ends at a loss: the stop, or the liquidation when that comes first. */
const lossAt = (t: Trade) => t.liquidation ?? t.stop;

/** Follows the price candle by candle. When one candle touches both, the loss counts. */
export function advance(trade: Trade, candles: Candle[]): Trade {
  let t = trade;
  const dir = t.side === "long" ? 1 : -1;
  for (const c of candles) {
    if (isDone(t)) break;
    if (c.time < t.checked) continue;
    t = { ...t, checked: c.closeTime + 1 };
    const fresh = t.status === "waiting";
    if (fresh) {
      if (c.low > t.entry || c.high < t.entry) continue;
      t = { ...t, status: "open", filled: c.time };
    }
    if (dir > 0 ? c.low <= lossAt(t) : c.high >= lossAt(t))
      t = { ...t, status: t.liquidation ? "liquidated" : "stop", closed: c.closeTime, exit: lossAt(t) };
    // In the candle of the entry the target may have come first, so it is not counted.
    else if (!fresh && (dir > 0 ? c.high >= t.target : c.low <= t.target))
      t = { ...t, status: "target", closed: c.closeTime, exit: t.target };
  }
  return t;
}

/** Result in R (1 = the amount risked), after fees. */
export function resultR(t: Trade, exit = t.exit): number | null {
  if (exit === undefined) return null;
  const dir = t.side === "long" ? 1 : -1;
  return (dir * (exit - t.entry) - TAKER_FEE * (t.entry + exit)) / Math.abs(t.entry - lossAt(t));
}

/** The trades as a table for a spreadsheet, newest first as given. */
export function toCsv(trades: Trade[]): string {
  const time = (ms?: number) => (ms !== undefined ? new Date(ms).toISOString().slice(0, 16).replace("T", " ") : "");
  const rows = trades.map((t) => [
    ...[time(t.added), t.base, t.side, t.status, t.entry, t.target, t.stop, t.liquidation ?? "", t.exit ?? "", time(t.closed)],
    isDone(t) ? (resultR(t)?.toFixed(2) ?? "") : "",
  ]);
  const head = ["added (UTC)", "coin", "side", "status", "entry", "target", "stop", "liquidation", "exit", "closed (UTC)", "result (R)"];
  return [head, ...rows].map((row) => row.join(",")).join("\r\n") + "\r\n";
}

export interface Group {
  label: string;
  trades: number;
  winRate: number;
  averageR: number;
}

export interface Lessons {
  all: Group | null;
  groups: Group[];
  notes: string[];
}

/** Groups need this many results before anything is said about them. */
export const ENOUGH = { total: 10, group: 5, habit: 10 };

/** Turkish and English names of common CoinGlass drawings; others are not reported. */
const TOOLS: Record<string, [string, string]> = {
  trendLine: ["Trend çizgisi", "Trend line"],
  horizontalLine: ["Yatay çizgi", "Horizontal line"],
  horizontalRay: ["Yatay ışın", "Horizontal ray"],
  parallelChannel: ["Paralel kanal", "Parallel channel"],
  fibRetracement: ["Fibonacci", "Fibonacci"],
  rectangle: ["Dikdörtgen", "Rectangle"],
};

const HOURS: [string, string][] = [
  ["Gece (00-06)", "Night (00-06)"],
  ["Sabah (06-12)", "Morning (06-12)"],
  ["Öğleden sonra (12-18)", "Afternoon (12-18)"],
  ["Akşam (18-24)", "Evening (18-24)"],
];
/** Turkey is UTC+3 all year; in English the visitor's own clock counts. */
const partOfDay = (time: number) =>
  Math.floor((language.get() === "en" ? new Date(time).getHours() : (((time / 3_600_000 + 3) % 24) + 24) % 24) / 6);

/** What the finished trades have in common. */
export function lessons(trades: Trade[]): Lessons {
  const done = trades.flatMap((t) => {
    const r = isDone(t) ? resultR(t) : null;
    return r === null ? [] : [{ t, r }];
  });
  const group = (label: string, keep: (t: Trade) => boolean): Group | null => {
    const list = done.filter((d) => keep(d.t));
    if (!list.length) return null;
    return {
      label,
      trades: list.length,
      winRate: list.filter((d) => d.r > 0).length / list.length,
      averageR: list.reduce((s, d) => s + d.r, 0) / list.length,
    };
  };
  const newsSide = (t: Trade) => (t.news === "up" ? "long" : t.news === "down" ? "short" : null);
  // Many small groups always contain a lucky one, so habits need more results.
  const habits = [
    ...[...new Set(done.map((d) => d.t.base))].map((b) => group(`Coin: ${b}`, (t) => t.base === b)),
    ...HOURS.map((label, i) => group(say(...label), (t) => partOfDay(t.added) === i)),
    ...Object.entries(TOOLS).map(([kind, [tr, en]]) =>
      group(say(`${tr} çizdiğinde`, `With a drawn ${en.toLowerCase()}`), (x) => !!x.tools?.includes(kind)),
    ),
  ].filter((g) => g && g.trades >= ENOUGH.habit);
  const groups = [
    group(say("Long işlemler", "Long trades"), (t) => t.side === "long"),
    group(say("Short işlemler", "Short trades"), (t) => t.side === "short"),
    group(say("Yön puanıyla aynı yönde", "With the direction score"), (t) => t.direction === t.side),
    group(say("Yön puanına ters", "Against the direction score"), (t) => t.direction !== null && t.direction !== "neutral" && t.direction !== t.side),
    group(say("Yön puanı nötrken", "While the direction score was neutral"), (t) => t.direction === "neutral"),
    group(say("Haber havasıyla aynı yönde", "With the news mood"), (t) => newsSide(t) === t.side),
    group(say("Haber havasına ters", "Against the news mood"), (t) => newsSide(t) !== null && newsSide(t) !== t.side),
    ...habits,
  ].filter((g) => g !== null);

  const lower = (label: string) => label[0].toLocaleLowerCase(language.get()) + label.slice(1);
  const notes: string[] = [];
  if (done.length >= ENOUGH.total) {
    const known = groups.filter((g) => g.trades >= ENOUGH.group).sort((a, b) => a.averageR - b.averageR);
    const [worst, best] = [known[0], known.at(-1)];
    if (worst && worst.averageR < 0)
      notes.push(
        say(
          `En çok kaybettiren: ${lower(worst.label)}, işlem başına ortalama ${worst.averageR.toFixed(2)}R.`,
          `Losing the most: ${lower(worst.label)}, ${worst.averageR.toFixed(2)}R per trade on average.`,
        ),
      );
    if (best && best.averageR > 0)
      notes.push(
        say(
          `En iyi giden: ${lower(best.label)}, işlem başına ortalama +${best.averageR.toFixed(2)}R.`,
          `Going best: ${lower(best.label)}, +${best.averageR.toFixed(2)}R per trade on average.`,
        ),
      );
  }
  return { all: group(say("Toplam", "Total"), () => true), groups, notes };
}
