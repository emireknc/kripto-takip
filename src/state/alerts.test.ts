import { expect, it } from "vitest";
import type { Direction } from "@/lib/types";
import { addAlert, alerts, directionChanges, isHit, removeAlert } from "./alerts";

it("fires in the direction set at creation", () => {
  addAlert("BTCUSDT", 110, 100);
  addAlert("BTCUSDT", 90, 100);
  const [up, down] = alerts.get();
  expect([isHit(up, 109), isHit(up, 110)]).toEqual([false, true]);
  expect([isHit(down, 91), isHit(down, 90)]).toEqual([false, true]);
  removeAlert(up.key);
  expect(alerts.get()).toEqual([down]);
});

it("reports a label change once, and never the first label", () => {
  const seen = new Map<string, Direction>();
  const now: Record<string, Direction | undefined> = { A: "neutral", B: undefined };
  const run = () => directionChanges(seen, ["A", "B"], (id) => now[id]);
  expect(run()).toEqual([]);
  now.A = "short";
  now.B = "long";
  expect(run()).toEqual([{ id: "A", from: "neutral", to: "short" }]);
  expect(run()).toEqual([]);
});
