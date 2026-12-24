import { describe, expect, it } from "vitest";
import { advance, lessons, problem, resultR, type Trade } from "./journal";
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
