import { expect, it } from "vitest";
import { RELEASE_KINDS, RELEASES } from "./releases";

it("joins past and coming releases without doubles", () => {
  for (const kind of RELEASE_KINDS) {
    const times = RELEASES.filter((r) => r.kind === kind).map((r) => r.time);
    expect(new Set(times).size).toBe(times.length);
    // Never two within ten days, never a hole longer than the 2025 shutdown left.
    for (let i = 1; i < times.length; i++) {
      const days = (times[i] - times[i - 1]) / 86_400_000;
      expect(days).toBeGreaterThan(10);
      expect(days).toBeLessThan(80);
    }
  }
  expect(new Date(RELEASES.find((r) => r.kind === "cpi")!.time).toISOString()).toBe("2022-09-13T12:30:00.000Z");
});
