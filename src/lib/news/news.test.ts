import { describe, expect, it } from "vitest";
import { parseFeed } from "./feeds";
import { mentions } from "./match";
import { analyzeSentiment } from "./sentiment";
import { QuotaError, readReply } from "./translate";

describe("coin matching", () => {
  it("matches names and symbols", () => {
    expect(mentions("BTC", "Bitcoin slips below $45,000")).toBe(true);
    expect(mentions("BTC", "Why BTC is falling")).toBe(true);
    expect(mentions("1000PEPE", "PEPE leads memecoins")).toBe(true);
    expect(mentions("VVV", "Venice’s AI token, VVV, extends gains")).toBe(true);
    expect(mentions("ONE", "ONE more thing about the token")).toBe(false);
    expect(mentions("SOL", "Solana ETF approved")).toBe(true);
  });
  it("avoids ordinary words and short symbols", () => {
    expect(mentions("ONE", "ONE thing to watch, and one more")).toBe(false);
    expect(mentions("GAS", "GAS fees and gas prices fall")).toBe(false);
    expect(mentions("NEAR", "Bitcoin is NEAR a new high")).toBe(false);
    expect(mentions("LINK", "Follow this LINK")).toBe(false);
    expect(mentions("ACT", "Congress passes CLARITY ACT")).toBe(false); // no known name
    expect(mentions("SOL", "A solution for SOLV holders")).toBe(false);
  });
  it("accepts unambiguous forms of ambiguous symbols", () => {
    expect(mentions("ONE", "Harmony (ONE) relaunches")).toBe(true);
    expect(mentions("GAS", "$GAS jumps 20%")).toBe(true);
    expect(mentions("ACT", "ACT/USDT delisted")).toBe(true);
    expect(mentions("LINK", "Chainlink adds feeds")).toBe(true);
  });
  it("separates coins whose names contain each other", () => {
    expect(mentions("BTC", "Bitcoin Cash forks again")).toBe(false);
    expect(mentions("BCH", "Bitcoin Cash forks again")).toBe(true);
    expect(mentions("ETH", "Ethereum Classic attacked")).toBe(false);
  });
});

it("labels by keyword, title first", async () => {
  const label = (title: string, summary = "") => analyzeSentiment({ title, summary });
  expect(await label("Bitcoin surges to record high")).toBe("up");
  expect(await label("Exchange hacked, funds stolen")).toBe("down");
  expect(await label("Weekly newsletter")).toBe("neutral");
  expect(await label("Weekly newsletter", "Prices tumbled")).toBe("down");
  expect(await label("Bank opens new banking desk")).toBe("neutral");
  expect(await label("Bitcoin fails to rally")).toBe("down");
  expect(await label("Bitcoin gives back some of its gains")).toBe("down");
  expect(await label("Developers test a network upgrade")).toBe("neutral");
});

it("parses RSS, strips markup and shortens", () => {
  const xml = `<rss><channel><item><title><![CDATA[A &amp; B]]></title><description><![CDATA[<p>${"word ".repeat(80)}</p>]]></description><link>https://x.test/a</link><pubDate>Mon, 21 Dec 2026 23:56:36 +0000</pubDate></item><item><title>bad</title><link>javascript:alert(1)</link><pubDate>Mon, 21 Dec 2026 23:56:36 +0000</pubDate></item></channel></rss>`;
  const items = parseFeed(xml, "S");
  expect(items).toHaveLength(1);
  expect(items[0].title).toBe("A & B");
  expect(items[0].summary.length).toBeLessThanOrEqual(181);
  expect(items[0].summary).not.toContain("<");
  expect(() => parseFeed("<html></html>", "S")).toThrow();
});

it("drops a repeated title and promo lines from the summary", () => {
  const xml = `<rss><channel><item><title>Big News</title><description>▶ Mag Big News Prices moved today. Read the full story on Mag</description><link>https://x.test/a</link><pubDate>Mon, 21 Dec 2026 23:56:36 +0000</pubDate></item></channel></rss>`;
  expect(parseFeed(xml, "Mag")[0].summary).toBe("Prices moved today.");
});

it("reads translations and tells a used-up limit from other failures", () => {
  const ok = { responseData: { translatedText: "Merhaba" }, responseStatus: 200, quotaFinished: false };
  expect(readReply(200, ok)).toBe("Merhaba");
  expect(() => readReply(200, { ...ok, quotaFinished: true })).toThrow(QuotaError);
  expect(() => readReply(429, null)).toThrow(QuotaError);
  expect(() => readReply(200, { ...ok, responseData: { translatedText: "MYMEMORY WARNING: YOU USED ALL" } })).toThrow(QuotaError);
  expect(() => readReply(500, null)).toThrow("translation failed");
});
