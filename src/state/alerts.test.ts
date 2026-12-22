import { expect, it } from "vitest";
import { addAlert, alerts, isHit, removeAlert } from "./alerts";

it("fires in the direction set at creation", () => {
  addAlert("BTCUSDT", 110, 100);
  addAlert("BTCUSDT", 90, 100);
  const [up, down] = alerts.get();
  expect([isHit(up, 109), isHit(up, 110)]).toEqual([false, true]);
  expect([isHit(down, 91), isHit(down, 90)]).toEqual([false, true]);
  removeAlert(up.key);
  expect(alerts.get()).toEqual([down]);
});
