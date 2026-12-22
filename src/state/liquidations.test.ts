import { expect, it } from "vitest";
import { addLiquidation, liquidations, toLiquidation } from "./liquidations";

const order = (s: string, S: "BUY" | "SELL", ap: string, z: string) => ({ o: { s, S, ap, p: "1", z, T: 5 } });

it("maps SELL to a long liquidation and BUY to a short, and totals them", () => {
  const long = toLiquidation(order("BTCUSDT", "SELL", "100", "2"));
  expect(long).toMatchObject({ side: "long", price: 100, usd: 200, time: 5 });
  addLiquidation(long);
  addLiquidation(toLiquidation(order("BTCUSDT", "BUY", "100", "1")));
  addLiquidation(toLiquidation(order("ETHUSDT", "BUY", "10", "1")));
  const s = liquidations.get();
  expect(s.total).toEqual({ long: 200, short: 110, count: 3 });
  expect(s.byCoin.BTCUSDT).toEqual({ long: 200, short: 100, count: 2 });
  expect(s.events[0].id).toBe("ETHUSDT");
});
