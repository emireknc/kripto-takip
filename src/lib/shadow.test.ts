import { expect, it } from "vitest";
import type { Learned } from "./learn";
import type { Release } from "./releases";
import { estimateId, settle } from "./scorecard";
import fixture from "./shadow.fixture.json";
import { liveResults, modelRange, passedModel, shadowEstimates, usableModel, withModel, type ShadowModel } from "./shadow";

const model = fixture.model as unknown as ShadowModel;
const candles = fixture.candles.map(([time, open, high, low, close, volume, quoteVolume, trades, takerBuy]) => ({
  time, open, high, low, close, volume, quoteVolume, trades, takerBuy, closeTime: time + 3_600_000 - 1,
}));
const last = candles[candles.length - 1];
const asOf = last.closeTime + 1;
const own = { asOf, ranges: [{ candles: 4, low: 1, high: 2, held: 0.8 }, { candles: 16, low: 1, high: 2, held: 0.8 }] } as unknown as Learned;
const graded = (hours: number, ok: boolean): ShadowModel => ({
  ...model,
  exam: { ...model.exam, results: [{ hours, gain: 0.02, low: 0.01, high: 0.03, held: 0.79, passed: ok }] },
});

it("gives the same ranges as the Python code that taught it", () => {
  fixture.ranges.forEach(([low, high], n) => {
    const r = modelRange(model, "AUSDT", candles, 4, candles.length - fixture.ranges.length + n, fixture.releases as Release[])!;
    expect(r.low).toBeCloseTo(low, 9);
    expect(r.high).toBeCloseTo(high, 9);
  });
});

it("says nothing without enough candles, for unknown coins and with broken data", () => {
  expect(modelRange(model, "AUSDT", candles.slice(-900), 4)).toBeNull();
  expect(modelRange(model, "BUSDT", candles, 4)).toBeNull();
  expect(modelRange(model, "AUSDT", candles, 16)).toBeNull();
  expect(modelRange(model, "AUSDT", [...candles.slice(0, -1), { ...last, takerBuy: NaN }], 4)).toBeNull();
});

it("reaches the site only for lengths that passed, and only for the same moment", () => {
  expect(passedModel(graded(4, false))).toBeNull();
  expect(withModel(own, graded(4, false), "AUSDT", candles)).toEqual(own);
  const ok = passedModel(graded(4, true))!;
  const { ranges } = withModel(own, ok, "AUSDT", candles);
  expect(ranges[0]).toMatchObject({ model: true, held: 0.79 });
  expect(ranges[0].low).toBeLessThan(last.close);
  expect(ranges[1]).toEqual(own.ranges[1]);
  expect(withModel(own, ok, "AUSDT", candles.slice(0, -1))).toBe(own);
});

it("refuses an old or broken model", () => {
  expect(usableModel(model, model.trainedTo + 86_400_000)).toBe(true);
  expect(usableModel(model, model.trainedTo + 11 * 86_400_000)).toBe(false);
  expect(usableModel(null, 0)).toBe(false);
  expect(usableModel({ error: "unavailable" }, 0)).toBe(false);
});

it("stores the site's range of the same moment and compares both", () => {
  const [e, ...rest] = shadowEstimates(model, { id: "AUSDT", base: "A", decimals: 2 }, candles, own);
  expect(rest).toEqual([]);
  expect(e).toMatchObject({ candles: 4, asOf, due: asOf + 4 * 3_600_000, site: { low: 1, high: 2 }, model: "test" });
  expect(estimateId(e)).not.toBe(estimateId({ ...e, model: undefined }));
  const later = Array.from({ length: 4 }, (_, i) => ({ ...last, time: asOf + i * 3_600_000 }));
  const done = settle(e, later)!;
  const wide = { ...done, site: { low: e.low - 5, high: e.high + 5 } };
  const [r] = liveResults([wide, e]);
  expect(r).toMatchObject({ hours: 4, results: 1, held: 1, siteHeld: 1 });
  expect(r.gain).toBeCloseTo(10 / (e.high - e.low + 10));
});
