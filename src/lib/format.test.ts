import { expect, it } from "vitest";
import { price, usd } from "./format";

it("shows dollar amounts", () => {
  expect(price(44850.1, 2)).toBe("$44,850.10");
  expect(price(0.0000031, 8)).toBe("$0.00000310");
  expect([usd(457), usd(1500), usd(2.5e6), usd(1.034e10)]).toEqual(["$457", "$1.5 bin", "$2.50 Mn", "$10.34 Mr"]);
});
