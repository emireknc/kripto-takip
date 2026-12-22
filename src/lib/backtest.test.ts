import { describe, expect, it } from "vitest";
import { backtest } from "./backtest";
import { fromCloses } from "./testing";
import type { Candle } from "./types";

const M15 = 900_000;
function hourly(c: Candle[]): Candle[] {
  const out: Candle[] = [];
  for (let i = 0; i + 4 <= c.length; i += 4) {
    const g = c.slice(i, i + 4);
    out.push({
      time: g[0].time,
      closeTime: g[3].closeTime,
      open: g[0].open,
      close: g[3].close,
      high: Math.max(...g.map((x) => x.high)),
      low: Math.min(...g.map((x) => x.low)),
      volume: 400,
    });
  }
  return out;
}
const noisy = (n: number) => {
  let x = 7,
    p = 100;
  return Array.from({ length: n }, () => ((x = (x * 16807) % 2147483647), (p *= 1 + (x / 2147483647 - 0.5) * 0.02)));
};

describe("backtest", () => {
  it("needs enough candles", () => expect(backtest(fromCloses(noisy(100)), [])).toBeNull());

  it("holds one long through a steady uptrend and pays two fees", () => {
    const c = fromCloses(
      Array.from({ length: 600 }, (_, i) => 100 * 1.001 ** i),
      M15,
    );
    const res = backtest(c, hourly(c), 0.001)!;
    expect(res.trades).toBe(1);
    expect(res.winRate).toBe(1);
    // Same entry, exit and fees as buy and hold.
    expect(res.returnAfterFees).toBeCloseTo((c[599].close / c[201].open) * 0.999 - 0.001 - 1, 6);
    expect(res.maxDrawdown).toBeLessThan(0.002); // only fees, the price never falls
  });

  it("profits from shorts in a downtrend while buy and hold loses", () => {
    const c = fromCloses(
      Array.from({ length: 600 }, (_, i) => 100 * 0.999 ** i),
      M15,
    );
    const res = backtest(c, hourly(c))!;
    expect(res.returnAfterFees).toBeGreaterThan(0);
    expect(res.buyHold).toBeLessThan(0);
  });

  it("fees only ever reduce the return", () => {
    const c = fromCloses(noisy(1500), M15);
    const free = backtest(c, hourly(c), 0)!;
    const paid = backtest(c, hourly(c), 0.001)!;
    expect(paid.trades).toBe(free.trades);
    expect(paid.trades).toBeGreaterThan(5);
    expect(paid.returnAfterFees).toBeLessThan(free.returnAfterFees);
  });

  it("does not look ahead: higher candles that have not closed are ignored", () => {
    const c = fromCloses(noisy(1500), M15);
    const h = hourly(c);
    const end = c[c.length - 1].closeTime;
    const future = h.map((x, i) => ({ ...x, time: end + 1 + i, closeTime: end + 2 + i, close: x.close * 5 }));
    expect(backtest(c, [...h, ...future])).toEqual(backtest(c, h));
  });

  it("does not look ahead: the last candle's close cannot change earlier trades", () => {
    const c = fromCloses(noisy(1200), M15);
    const changed = c.map((x, i) => (i === c.length - 1 ? { ...x, close: x.close * 1.5, high: x.high * 1.5 } : x));
    expect(backtest(changed, hourly(c))!.trades).toBe(backtest(c, hourly(c))!.trades);
  });
});
