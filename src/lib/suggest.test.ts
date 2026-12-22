import { expect, it } from "vitest";
import { habit, suggest, type Visit } from "./suggest";
import type { Direction } from "./types";

const DAY = 86_400_000;
const visits = (...d: Direction[]): Visit[] => d.map((direction, i) => ({ id: `C${i}`, direction, time: 100 * DAY }));

it("needs enough recent visits and a clear majority", () => {
  expect(habit(visits("short", "short"), 100 * DAY)).toBeNull();
  expect(habit(visits("short", "short", "long"), 100 * DAY)).toBe("short");
  expect(habit(visits("short", "long", "neutral"), 100 * DAY)).toBeNull();
  expect(habit(visits("short", "short", "short"), 108 * DAY)).toBeNull();
});

it("ranks by strength and follows the habit", () => {
  const list = [
    { id: "A", score: -40, direction: "short" as const },
    { id: "B", score: 80, direction: "long" as const },
    { id: "C", score: -70, direction: "short" as const },
    { id: "D", score: 10, direction: "neutral" as const },
  ];
  expect(suggest(list, "short").map((c) => c.id)).toEqual(["C", "A"]);
  expect(suggest(list, null).map((c) => c.id)).toEqual(["B", "C", "A"]);
  expect(suggest(list, null, 1)).toHaveLength(1);
});
