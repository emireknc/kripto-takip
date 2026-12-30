import { describe, expect, it } from "vitest";
import { coinFor, parseInstall, parseState, timeframeFor } from "./extension";
import type { Coin } from "./types";

const message = {
  type: "state",
  version: "1.0.0",
  code: "0b7f1c52-4a5e-4c1d-9a43-0d7a54a0c1aa",
  status: "ok",
  exchange: "Binance",
  symbol: "BTCUSDT",
  base: "BTC",
  interval: "h1",
  position: { side: "long", entry: 100, target: 110, stop: 95 },
  tools: ["trendLine", "<b>"],
};

describe("messages from the extension", () => {
  it("reads a position and drops what it does not know", () => {
    expect(parseState(message)).toMatchObject({ position: message.position, tools: ["trendLine"] });
    expect(parseState({ ...message, position: { ...message.position, stop: NaN } })?.position).toBeNull();
    expect(parseState({ ...message, type: "other" })).toBeNull();
  });
  it("reads the journal code apart from the chart, also from versions that sent both at once", () => {
    const { code } = message;
    expect(parseInstall({ type: "code", code, version: "2.0.0", store: true })).toEqual({ code, version: "2.0.0", store: true });
    expect(parseInstall(message)).toEqual({ code, version: "1.0.0", store: false });
    expect(parseInstall({ type: "code", code: "x" })).toBeNull();
    // The page only sends the chart: that is no install.
    expect(parseInstall({ ...message, code: undefined })).toBeNull();
    expect(parseState({ ...message, code: undefined })).not.toBeNull();
    expect(parseState({ type: "code", code })).toBeNull();
  });
  it("shows everything unless the card is asked for", () => {
    expect(parseState(message)?.view).toBe("full");
    expect(parseState({ ...message, view: "mini" })?.view).toBe("mini");
    expect(parseState({ ...message, view: "<b>" })?.view).toBe("full");
  });
  it("reads the followed coins and the wishes, also from copies that send neither", () => {
    expect(parseState(message)).toMatchObject({ list: null, wants: ["toSupport", "toResistance", "support", "resistance"] });
    expect(parseState({ ...message, list: ["BTC", "<b>", 3], wants: ["support", "x"] })).toMatchObject({ list: ["BTC"], wants: ["support"] });
    expect(parseState({ ...message, wants: [] })?.wants).toEqual([]);
  });
  it("finds the pair on Binance", () => {
    const btc: Coin = { id: "BTCUSDT", base: "BTC", market: "futures", decimals: 1 };
    const byId = new Map([[btc.id, btc]]);
    const state = parseState(message)!;
    expect(coinFor(state, byId)).toBe(btc);
    expect(coinFor({ ...state, exchange: "OKX", symbol: "BTC-USDT-SWAP" }, byId)).toBe(btc);
    expect(coinFor({ ...state, symbol: "XAUUSD", base: "XAU" }, byId)).toBeUndefined();
  });
  it("picks the nearest learned timeframe", () => {
    expect(["m1", "m15", "m30", "h1", "h2", "h4", "h12", "h24", "d1", "w1", "?"].map(timeframeFor)).toEqual(
      ["5m", "15m", "15m", "1h", "1h", "4h", "4h", "1d", "1d", "1d", "15m"],
    );
  });
});

it("speaks Turkish unless the extension says English", () => {
  expect(parseState(message)?.lang).toBe("tr");
  expect(parseState({ ...message, lang: "en" })?.lang).toBe("en");
  expect(parseState({ ...message, lang: "<b>" })?.lang).toBe("tr");
});
