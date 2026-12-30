import { describe, expect, it, vi } from "vitest";
import { figuresOf, readFed, readLabor, surprise, type WeekEntry } from "./figures";
import { isGeneral } from "./news/general";
import { namedDay, parseLabels } from "./news/labels";
import type { NewsItem, RawNews } from "./news/types";
import { newsMarks, releaseMarks } from "./radar";

const entry = (title: string, date: string, forecast = "", previous = "", impact = "High"): WeekEntry => ({
  title, date, forecast, previous, impact, country: "USD",
});
const JOBS = Date.parse("2027-01-08T13:30:00Z");

describe("published figures", () => {
  it("reads the Fed's range in both wordings", () => {
    expect(readFed("decided to raise the target range for the federal funds rate by 1/4 percentage point to 4 to 4-1/4 percent, in")).toEqual({ "Federal Funds Rate": "4.25%" });
    expect(readFed("to maintain the target range for the federal funds rate at 3-1/2 to 3&#8209;3/4 percent".replace("&#8209;", "‑"))).toEqual({ "Federal Funds Rate": "3.75%" });
    expect(readFed("no decision")).toEqual({});
  });
  it("uses only the month the release is about", () => {
    const series = [
      { seriesID: "CES0000000001", data: [{ year: "2026", period: "M12", value: "159300" }, { year: "2026", period: "M11", value: "159209" }] },
      { seriesID: "LNS14000000", data: [{ year: "2026", period: "M12", value: "4.1" }] },
    ];
    expect(readLabor("jobs", series, JOBS)).toEqual({ "Non-Farm Employment Change": "91K", "Unemployment Rate": "4.1%" });
    expect(readLabor("jobs", series, Date.parse("2027-02-05T13:30:00Z"))).toEqual({});
  });
  it("reads a surprise only when both numbers are known", () => {
    const week = [entry("CPI m/m", "", "0.3%", "0.2%")];
    expect(surprise("cpi", figuresOf("cpi", week, {}))).toBeNull();
    expect(surprise("cpi", figuresOf("cpi", week, { "CPI m/m": "0.2%" }))).toBe("up");
    expect(surprise("cpi", figuresOf("cpi", week, { "CPI m/m": "0.4%" }))).toBe("down");
    expect(surprise("cpi", figuresOf("cpi", week, { "CPI m/m": "0.3%" }))).toBe("neutral");
  });
});

describe("marks under the chart", () => {
  it("shows expected and published figures, and never asks for a result before the release", async () => {
    const week = [entry("Non-Farm Employment Change", "2027-01-08T08:30:00-05:00", "70K", "-6K"), entry("FOMC Meeting Minutes", "2027-01-06T14:00:00-05:00")];
    const actual = vi.fn(async () => ({ "Non-Farm Employment Change": "91K" }));
    const before = await releaseMarks(JOBS - 3_600_000, week, actual);
    expect(before.find((m) => m.time === JOBS)).toMatchObject({ effect: "open", figures: [{ expected: "70K", previous: "-6K" }] });
    expect(actual).not.toHaveBeenCalled();
    expect(before.some((m) => m.title === "Fed toplantı tutanakları")).toBe(true);
    const after = await releaseMarks(JOBS + 60_000, week, actual);
    expect(after.find((m) => m.time === JOBS)?.figures?.[0]).toMatchObject({ expected: "70K", actual: "91K" });
  });
  it("keeps a mark when the result cannot be loaded", async () => {
    const marks = await releaseMarks(JOBS + 60_000, [], () => Promise.reject(new Error("down")));
    expect(marks.find((m) => m.time === JOBS)?.effect).toBe("open");
  });
  it("chooses news about the asked coins or the whole market", () => {
    const now = JOBS;
    const n = (title: string, more: Partial<NewsItem> = {}): NewsItem => ({ title, summary: "", source: "s", url: title, time: now - 1000, sentiment: "up", ...more });
    const ai = (impact: 1 | 2 | 3, when?: number) => ({ ai: { title: "t", reason: "r", impact, when } });
    const items = [n("Solana ETF approved"), n("Cardano rallies"), n("Solana opinion", ai(1)), n("Big ruling", ai(3)), n("Solana unlock", ai(2, now + 5 * 86_400_000)), n("Solana old", { time: now - 9 * 86_400_000 })];
    const marks = newsMarks(items, ["SOL"], now);
    expect(marks.map((m) => m.id).sort()).toEqual(["Big ruling", "Solana ETF approved", "Solana unlock"]);
    // Words alone are no reading; a hack has one from published studies.
    expect(marks.find((m) => m.id === "Solana ETF approved")?.effect).toBe("unread");
    expect(newsMarks([n("Solana bridge hacked", { sentiment: "neutral" })], ["SOL"], now)[0].effect).toBe("down");
    expect(marks.find((m) => m.id === "Solana unlock")).toMatchObject({ time: now + 5 * 86_400_000, allDay: true });
  });
  it("keeps news on the day it is about, before and after that day", () => {
    const [now, day] = [JOBS, 86_400_000];
    const n = (published: number, when: number): NewsItem => ({ title: "SOL upgrade", summary: "", source: "s", url: "u", time: now - published * day, sentiment: "up", ai: { title: "t", reason: "r", impact: 2, when: now + when * day } });
    // Published long ago, still to come; and just past.
    expect(newsMarks([n(40, 8)], ["SOL"], now)[0].time).toBe(now + 8 * day);
    expect(newsMarks([n(10, -2)], ["SOL"], now)[0].time).toBe(now - 2 * day);
    expect(newsMarks([n(30, -9)], ["SOL"], now)).toEqual([]);
  });
  it("tells general news from news about one coin", () => {
    const n = (title: string, impact?: 1 | 2 | 3): NewsItem => ({ title, summary: "", source: "s", url: title, time: 1, sentiment: "up", ...(impact && { ai: { title: "t", reason: "r", impact } }) });
    expect([n("Fed officials see more rate hikes"), n("Big ruling", 3), n("Solana upgrade", 2), n("Fed fan opinion", 1), n("Solana news"), n("CFTC faces Jan. 5 deadline", 2), n("CFTC chair speaks")].map(isGeneral)).toEqual([true, true, false, false, false, true, false]);
  });
});

describe("AI labels", () => {
  const item: RawNews = { title: "SEC to decide on Jan. 15", summary: "", body: "The SEC decides on Jan. 15.", source: "s", url: "u", time: Date.parse("2026-12-30T10:00:00Z") };
  it("accepts a future day only when the text names it", () => {
    expect(namedDay("2027-01-15", item.body, item.time)).toBe(Date.parse("2027-01-15T12:00:00Z"));
    expect(namedDay("2027-01-16", item.body, item.time)).toBeUndefined();
    expect(namedDay("2026-01-15", item.body, item.time)).toBeUndefined();
    expect(namedDay("2027-01-01", "Jan. 15", item.time)).toBeUndefined();
  });
  it("ignores incomplete or unknown answers", () => {
    const good = { n: 0, effect: "up", impact: 2, title: "SEC 15 Ocak'ta karar verecek", reason: "Belirsizlik.", when: "2027-01-15" };
    expect(parseLabels({ news: [good] }, [item]).get("u")).toMatchObject({ sentiment: "up", impact: 2, when: expect.any(Number) });
    expect(parseLabels({ news: [{ ...good, effect: "moon" }, { ...good, n: 7 }, null] }, [item]).size).toBe(0);
    expect(() => parseLabels("no", [item])).toThrow();
  });
});

describe("marks in English", () => {
  const now = Date.parse("2027-01-06T12:00:00Z");
  const news = (ai: NewsItem["ai"]): NewsItem => ({
    title: "SEC sues Solana Labs", summary: "", source: "CoinDesk", url: "https://example.com/1", time: now - 1000, sentiment: "down", ai,
  });
  it("keeps the original headline and the English reason", () => {
    const ai = { title: "SEC dava açtı", reason: "Dava satış getirebilir.", reasonEn: "The lawsuit may bring selling.", impact: 3 as const };
    expect(newsMarks([news(ai)], ["SOL"], now, "en")[0]).toMatchObject({ title: "SEC sues Solana Labs", note: "The lawsuit may bring selling." });
    expect(newsMarks([news(ai)], ["SOL"], now)[0]).toMatchObject({ title: "SEC dava açtı", note: "Dava satış getirebilir." });
  });
  it("has no Turkish left in the calendar", async () => {
    const marks = await releaseMarks(now, [entry("FOMC Meeting Minutes", "2027-01-06T14:00:00-05:00", "", "1")], async () => ({}), "en");
    expect(marks.length).toBeGreaterThan(1);
    expect(JSON.stringify(marks)).not.toMatch(/[çğıöşüÇĞİÖŞÜ]/);
  });
});
