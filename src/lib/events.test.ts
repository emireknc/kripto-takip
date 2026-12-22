import { expect, it } from "vitest";
import { EVENTS, zonedTime } from "./events";
import { eventTime } from "./format";

it("converts New York time with and without daylight saving", () => {
  expect(new Date(zonedTime("2027-01-27", "14:00", "America/New_York")).toISOString()).toBe("2027-01-27T19:00:00.000Z");
  expect(new Date(zonedTime("2027-03-17", "14:00", "America/New_York")).toISOString()).toBe("2027-03-17T18:00:00.000Z");
});

it("shows Turkey time", () => {
  expect(eventTime(zonedTime("2027-01-27", "14:00", "America/New_York"))).toContain("22:00");
  expect(eventTime(zonedTime("2027-03-17", "14:00", "America/New_York"))).toContain("21:00");
});

it("has valid events on weekdays", () => {
  expect(EVENTS.length).toBeGreaterThan(20);
  for (const e of EVENTS) {
    expect(Number.isFinite(e.time)).toBe(true);
    expect([0, 6]).not.toContain(new Date(e.time).getUTCDay());
  }
});
