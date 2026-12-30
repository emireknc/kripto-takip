import { describe, expect, it } from "vitest";
import { advance, alreadyOver, isFollowed, lessons, newer, parseTrade, problem, resultR, toCsv, wrongExit, type Trade } from "./journal";
import type { Candle } from "./types";

const M = 60_000;
const candle = (i: number, low: number, high: number): Candle => ({
  time: i * M,
  closeTime: (i + 1) * M - 1,
  open: low,
  close: high,
  low,
  high,
  volume: 1,
});
const trade = (patch: Partial<Trade> = {}): Trade => ({
  id: "1",
  coinId: "BTCUSDT",
  base: "BTC",
  decimals: 1,
  side: "long",
  entry: 100,
  target: 110,
  stop: 95,
  added: 0,
  score: 40,
  direction: "long",
  news: null,
  status: "waiting",
  checked: 0,
  ...patch,
});

describe("following a trade", () => {
  it("waits for the entry, then closes at the target", () => {
    const t = advance(trade(), [candle(0, 101, 120), candle(1, 99, 104), candle(2, 103, 111)]);
    expect(t).toMatchObject({ status: "target", exit: 110, filled: M });
    expect(resultR(t)).toBeCloseTo((10 - 0.0005 * 210) / 5);
  });
  it("counts the stop when one candle touches both, and does not trust the entry candle's high", () => {
    expect(advance(trade({ status: "open" }), [candle(0, 94, 111)]).status).toBe("stop");
    expect(advance(trade(), [candle(0, 99, 111)]).status).toBe("open");
  });
  it("mirrors shorts and skips candles already checked", () => {
    const short = trade({ side: "short", target: 90, stop: 105, status: "open", checked: 2 * M });
    expect(advance(short, [candle(0, 80, 120), candle(2, 89, 101)]).status).toBe("target");
  });
  it("rejects targets and stops on the wrong side", () => {
    expect(problem("long", 100, 110, 95)).toBeNull();
    expect(problem("short", 100, 110, 95)).not.toBeNull();
    expect(problem("long", 100, 110, 101)).not.toBeNull();
  });
});

it("says nothing about patterns until there are enough results", () => {
  const win = trade({ status: "target", exit: 110 });
  const loss = trade({ status: "stop", exit: 95, direction: "short" });
  expect(lessons([trade()]).all).toBeNull();
  expect(lessons([win, loss]).notes).toEqual([]);
  const l = lessons([...Array(6).fill(win), ...Array(5).fill(loss)]);
  expect(l.all).toMatchObject({ trades: 11, winRate: 6 / 11 });
  expect(l.notes[0]).toContain("yön puanına ters");
  expect(l.notes[1]).toContain("yön puanıyla aynı yönde");
});

describe("keeping two copies of a journal the same", () => {
  it("prefers the finished, then the earlier close, then the one checked last", () => {
    const open = trade({ status: "open", checked: 5 });
    const closed = trade({ status: "manual", closed: 9, exit: 104, checked: 3 });
    expect(newer(open, closed)).toBe(closed);
    expect(newer(closed, trade({ status: "stop", closed: 7, exit: 95 })).status).toBe("stop");
    expect(newer(open, trade({ checked: 6 })).checked).toBe(6);
    expect(newer(open, { ...open })).toBe(open);
  });
  it("keeps known fields of a valid trade and refuses the rest", () => {
    const id = "0b7f1c52-4a5e-4c1d-9a43-0d7a54a0c1aa";
    expect(parseTrade({ ...trade({ id }), extra: "x" })).toEqual(trade({ id }));
    expect(parseTrade({ ...trade({ id }), entry: "1" })).toBeNull();
    expect(parseTrade({ ...trade({ id }), coinId: "BTC&limit=1" })).toBeNull();
    expect(parseTrade(trade())).toBeNull();
  });
});

it("reports coins, hours and drawings only after ten results", () => {
  // 1970-01-01 03:00 in Turkey.
  const win = trade({ status: "target", exit: 110, tools: ["trendLine", "unknown"] });
  const labels = (n: number) => lessons(Array(n).fill(win)).groups.map((g) => g.label);
  expect(labels(9)).not.toContain("Coin: BTC");
  expect(labels(10)).toEqual(expect.arrayContaining(["Coin: BTC", "Gece (00-06)", "Trend çizgisi çizdiğinde"]));
});

it("keeps the context of a trade, without what is malformed", () => {
  const id = "0b7f1c52-4a5e-4c1d-9a43-0d7a54a0c1aa";
  const line = { type: "trendLine", points: [{ time: 1, price: 2 }] };
  const context = { tf: "1h", leverage: 10, lines: [line, { type: "<b>", points: [] }], zones: [{ price: 1, long: 2, short: 0 }] };
  expect(parseTrade({ ...trade({ id }), context })?.context).toEqual({ ...context, lines: [line] });
  expect(parseTrade({ ...trade({ id }), context: { leverage: "x", lines: 1 } })?.context).toEqual({ lines: [], zones: [] });
});

describe("isFollowed", () => {
  const same = { coinId: "BTCUSDT", side: "long", entry: 100, target: 110, stop: 95 } as const;
  it("finds the same unfinished position", () => {
    expect(isFollowed([trade()], same)).toBe(true);
    expect(isFollowed([trade({ status: "open" })], same)).toBe(true);
  });
  it("allows a moved box, another side and a repeat after the end", () => {
    expect(isFollowed([trade()], { ...same, stop: 94 })).toBe(false);
    expect(isFollowed([trade({ side: "short" })], same)).toBe(false);
    expect(isFollowed([trade({ status: "stop" })], same)).toBe(false);
  });
});

describe("alreadyOver", () => {
  it("accepts any price between stop and target, also away from the entry", () => {
    expect(alreadyOver("long", 110, 95, 109)).toBeNull();
    expect(alreadyOver("short", 90, 105, 91)).toBeNull();
  });
  it("refuses a position that would end at once", () => {
    expect(alreadyOver("long", 110, 95, 111)).toContain("hedefi");
    expect(alreadyOver("long", 110, 95, 94)).toContain("stopu");
    expect(alreadyOver("short", 90, 105, 89)).toContain("hedefi");
    expect(alreadyOver("short", 90, 105, 106)).toContain("stopu");
  });
});

describe("liquidation before the stop", () => {
  const long = trade({ status: "open", stop: 85, liquidation: 90.5 });
  it("ends the trade there, also when the price recovers to the target", () => {
    const t = advance(long, [candle(0, 88, 101), candle(1, 100, 111)]);
    expect(t).toMatchObject({ status: "liquidated", exit: 90.5 });
    expect(resultR(t)).toBeCloseTo(-1 - (0.0005 * 190.5) / 9.5);
  });
  it("mirrors shorts", () => {
    const short = trade({ side: "short", status: "open", target: 90, stop: 115, liquidation: 109.5 });
    expect(advance(short, [candle(0, 99, 109)]).status).toBe("open");
    expect(advance(short, [candle(0, 99, 110)]).status).toBe("liquidated");
  });
  it("is refused when the price is already past it", () => {
    expect(alreadyOver("long", 110, 85, 90, 90.5)).toContain("likidasyonu");
    expect(alreadyOver("long", 110, 85, 91, 90.5)).toBeNull();
  });
});

describe("a typed exit price", () => {
  const auto = trade({ status: "stop", closed: 1000, exit: 95 });
  const typed = trade({ status: "manual", closed: 1000, exit: 104, edited: 5000 });
  it("outranks the site's own result, and the last correction wins", () => {
    expect(newer(auto, typed)).toBe(typed);
    expect(newer(typed, auto)).toBe(typed);
    const again = { ...typed, exit: 103, edited: 6000 };
    expect(newer(typed, again)).toBe(again);
  });
  it("survives the trip to the server", () => {
    const id = "0b7f1c52-4a5e-4c1d-9a43-0d7a54a0c1aa";
    const t = { ...typed, id, liquidation: 90.5 };
    expect(parseTrade(t)).toEqual(t);
    expect(parseTrade({ ...t, liquidation: -1 })).toBeNull();
    expect(parseTrade({ ...t, exit: 0 })).toBeNull();
  });
  it("must be near the entry", () => {
    expect(wrongExit(100, 104)).toBeNull();
    expect(wrongExit(100, 0)).not.toBeNull();
    expect(wrongExit(100, 1040)).not.toBeNull();
  });
});

it("writes the trades as a table for a spreadsheet", () => {
  const [head, row, open] = toCsv([trade({ status: "target", exit: 110, closed: 60_000 }), trade({ status: "open" })]).split("\r\n");
  expect(head.split(",")).toHaveLength(11);
  expect(row).toBe("1970-01-01 00:00,BTC,long,target,100,110,95,,110,1970-01-01 00:01," + resultR(trade({ exit: 110 }))!.toFixed(2));
  expect(open.split(",")).toHaveLength(11);
});
