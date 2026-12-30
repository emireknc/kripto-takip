import { XMLParser } from "fast-xml-parser";
import { ECONOMY } from "./general";
import type { RawNews } from "./types";

/** All tested on 2026-12-31. `economy`: the feed has other subjects too, so only its headlines about the economy are taken. */
const FEEDS: { source: string; url: string; economy?: true }[] = [
  { source: "CoinDesk", url: "https://www.coindesk.com/arc/outboundfeeds/rss/?outputType=xml" },
  { source: "Cointelegraph", url: "https://cointelegraph.com/rss" },
  { source: "Decrypt", url: "https://decrypt.co/feed" },
  { source: "CryptoSlate", url: "https://cryptoslate.com/feed/" },
  { source: "The Block", url: "https://www.theblock.co/rss.xml" },
  { source: "Bitcoin Magazine", url: "https://bitcoinmagazine.com/feed" },
  { source: "CNBC Ekonomi", url: "https://www.cnbc.com/id/20910258/device/rss/rss.html", economy: true },
  { source: "CNBC Finans", url: "https://www.cnbc.com/id/10000664/device/rss/rss.html", economy: true },
  { source: "Fed", url: "https://www.federalreserve.gov/feeds/press_monetary.xml" },
];

export const NEWS_CACHE_SECONDS = 150;
const SUMMARY_LENGTH = 180;
/** Enough of the article for the AI model to see what it is about. */
const BODY_LENGTH = 1000;
const MAX_AGE = 3 * 86_400_000;

const parser = new XMLParser({ ignoreAttributes: true, htmlEntities: true, parseTagValue: false });

const text = (v: unknown): string => {
  const raw =
    typeof v === "string" ? v : typeof v === "object" && v && "#text" in v ? String((v as { "#text": unknown })["#text"]) : "";
  return raw
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/\s+/g, " ")
    .trim();
};

function shorten(s: string): string {
  if (s.length <= SUMMARY_LENGTH) return s;
  return `${s.slice(0, SUMMARY_LENGTH).replace(/\s+\S*$/, "")}…`;
}

/** Some feeds start the summary with "Source Title" or end it with a promo line. */
function cleanSummary(summary: string, title: string, source: string): string {
  let s = summary.replace(/^\W+/, "");
  for (const lead of [source, title]) if (s.startsWith(lead)) s = s.slice(lead.length).trim();
  return shorten(
    s.replace(/\s*(The post .+ appeared first on|Read (the )?full story on|This post .+ first appeared on).*$/i, ""),
  );
}

export function parseFeed(xml: string, source: string): RawNews[] {
  const items = parser.parse(xml)?.rss?.channel?.item;
  if (!items) throw new Error(`${source}: not an RSS feed`);
  return (Array.isArray(items) ? items : [items])
    .map((i) => ({
      title: text(i.title),
      summary: cleanSummary(text(i.description), text(i.title), source),
      body: (text(i["content:encoded"]) || text(i.description)).slice(0, BODY_LENGTH),
      source,
      url: text(i.link),
      time: Date.parse(text(i.pubDate)),
    }))
    .filter((i) => i.title && /^https?:\/\//.test(i.url) && Number.isFinite(i.time));
}

export async function loadNews(): Promise<{ items: RawNews[]; failed: string[] }> {
  const results = await Promise.allSettled(
    FEEDS.map(async ({ source, url, economy }) => {
      const res = await fetch(url, {
        next: { revalidate: NEWS_CACHE_SECONDS },
        signal: AbortSignal.timeout(8_000),
        headers: { accept: "application/rss+xml, application/xml, text/xml" },
      });
      if (!res.ok) throw new Error(`${source}: HTTP ${res.status}`);
      return parseFeed(await res.text(), source).filter((n) => !economy || ECONOMY.test(n.title));
    }),
  );
  const now = Date.now();
  const seen = new Set<string>();
  const items = results
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .filter((i) => now - i.time < MAX_AGE && i.time < now + 3_600_000 && !seen.has(i.url) && seen.add(i.url))
    .sort((a, b) => b.time - a.time);
  return {
    items,
    failed: FEEDS.filter((_, i) => results[i].status === "rejected").map((f) => f.source),
  };
}
