import { expect, it } from "vitest";
import { mergeCoins, multipliedContract } from "./binance/api";
import { searchCoins } from "./search";
import type { Coin } from "./types";

const coin = (base: string): Coin => ({ id: `${base}USDT`, base, market: "futures", decimals: 2 });
const list = ["SOLV", "SOL", "ISOL", "BTC", "INJ"].map(coin);
const find = (q: string) => searchCoins(list, q, () => 0).map((c) => c.base);

it("finds by base, pair and any case", () => {
  expect(find("sol")).toEqual(["SOL", "SOLV", "ISOL"]);
  expect(find("btc/usdt")).toEqual(["BTC"]);
  expect(find("inj")).toEqual(["INJ"]);
  expect(find("usdt")).toEqual([]);
  expect(find(" ")).toEqual([]);
});

it("prefers futures, keeps spot-only pairs and links multiplied contracts", () => {
  const raw = (symbol: string, contractType?: string, status = "TRADING") => ({
    symbol,
    baseAsset: symbol.replace("USDT", ""),
    quoteAsset: "USDT",
    status,
    contractType,
    filters: [{ filterType: "PRICE_FILTER", tickSize: "0.0010" }],
  });
  const coins = mergeCoins(
    [
      raw("BTCUSDT", "PERPETUAL"),
      raw("1000SHIBUSDT", "PERPETUAL"),
      raw("OLDUSDT", "PERPETUAL", "SETTLING"),
      raw("BTCUSDT_270326", "CURRENT_QUARTER"),
    ],
    [raw("BTCUSDT"), raw("SHIBUSDT")],
  );
  expect(coins.map((c) => [c.id, c.market])).toEqual([
    ["BTCUSDT", "futures"],
    ["1000SHIBUSDT", "futures"],
    ["SHIBUSDT", "spot"],
  ]);
  expect(coins[0].decimals).toBe(3);
  expect(multipliedContract(coins[2], coins)?.id).toBe("1000SHIBUSDT");
  expect(multipliedContract(coins[0], coins)).toBeUndefined();
});
