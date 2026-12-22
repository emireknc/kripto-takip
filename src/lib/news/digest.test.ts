import { expect, it } from "vitest";
import { summarizeDay } from "./digest";
import type { NewsItem, Sentiment } from "./types";

const NOW = 1_800_000_000_000;
let n = 0;
const item = (title: string, sentiment: Sentiment, hoursAgo = 1): NewsItem => ({
  title,
  summary: "",
  source: "Test",
  url: `https://example.com/${n++}`,
  time: NOW - hoursAgo * 3_600_000,
  sentiment,
});

it("groups the last 24 hours by topic, largest first", () => {
  const d = summarizeDay(
    [
      item("Bitcoin ETF outflows hit record", "down"),
      item("Ether ETFs lose money again", "down"),
      item("Protocol hacked for $10M", "down"),
      item("Old Bitcoin ETF story", "up", 30),
      item("A quiet weekend", "neutral"),
    ],
    NOW,
    ["BTC", "ETH", "SOL"],
  );
  expect(d.total).toBe(4);
  expect(d.counts).toEqual({ up: 0, down: 3, neutral: 1 });
  expect(d.mood).toBe("down");
  expect(d.topics.map((t) => [t.name, t.count, t.mood])).toEqual([
    ["ETF ve kurumsal alım", 2, "down"],
    ["Güvenlik ve saldırılar", 1, "neutral"],
  ]);
  expect(d.coins).toEqual([
    { base: "BTC", count: 1, up: 0, down: 1, mood: "neutral" },
    { base: "ETH", count: 1, up: 0, down: 1, mood: "neutral" },
    { base: "SOL", count: 0, up: 0, down: 0, mood: "neutral" },
  ]);
});

it("is not called balanced when one side clearly leads among many neutral items", () => {
  const many = (k: number, s: Sentiment) => Array.from({ length: k }, () => item("Update", s));
  expect(summarizeDay([...many(5, "up"), ...many(13, "down"), ...many(52, "neutral")], NOW).mood).toBe("down");
  expect(summarizeDay([...many(9, "up"), ...many(11, "down"), ...many(5, "neutral")], NOW).mood).toBe("neutral");
});

it("stays neutral without a clear lead and when there is no news", () => {
  expect(summarizeDay([item("Price up", "up"), item("Price mixed", "neutral")], NOW).mood).toBe("neutral");
  expect(summarizeDay([], NOW)).toMatchObject({ total: 0, topics: [], mood: "neutral" });
});
