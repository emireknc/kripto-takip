import type { Sentiment } from "./types";

const UP = [
  /\b(surg|soar|rall(y|ie)|jump|climb|rebound|recover)/i,
  /\b(gains?|gained|bullish|breakout|outperform|all-time high|record high|new high)\b/i,
  /\b(approv(e|es|ed|al)|inflows?|accumulat|adopt(s|ed|ion)|upgrade[sd]?)\b/i,
];
const DOWN = [
  /\b(crash|plung|tumbl|slump|plummet|sink|slid(e|es|ing)?\b)/i,
  /\b(drops?|dropped|falls?|fell|loss(es)?|bearish|sell-?off|new low|liquidat\w*|outflows?)\b/i,
  /\b(hack\w*|exploit\w*|stolen|scam|fraud|lawsuit|sues?|sued|charged|ban(s|ned)?|bankrupt\w*|delist\w*|reject\w*)\b/i,
];

/**
 * The single place where news is labelled. Replace the body to call an AI
 * model; callers only rely on the signature and run on the server.
 */
export async function analyzeSentiment(news: { title: string; summary: string }): Promise<Sentiment> {
  // The headline states the point; the summary only decides when it is unclear.
  for (const text of [news.title, news.summary]) {
    const score = UP.filter((r) => r.test(text)).length - DOWN.filter((r) => r.test(text)).length;
    if (score !== 0) return score > 0 ? "up" : "down";
  }
  return "neutral";
}
