import type { Sentiment } from "./types";

const UP = [
  /\b(surg|soar|rall(y|ie)|jump|climb|rebound|recover)/i,
  /\b(gains?|gained|bullish|breakout|outperform|all-time high|record high|new high)\b/i,
  /\b(approv(e|es|ed|al)|inflows?|accumulat|adopt(s|ed|ion)|legali[sz]\w*|rolls? out)\b/i,
];
const DOWN = [
  /\b(crash|plung|tumbl|slump|plummet|sink|slid(e|es|ing)?\b)/i,
  /\b(drops?|dropped|falls?|fell|loss(es)?|bearish|sell-?off|new low|liquidat\w*|outflows?|slip(s|ped|ping)?|retreat\w*)\b/i,
  /\b(hack\w*|exploit\w*|stolen|scam|fraud|lawsuit|sues?|sued|charged|ban(s|ned)?|bankrupt\w*|delist\w*|reject\w*)\b/i,
  /\b(shut(s|ting)? down|theft|crackdown|cracks? down|halt(s|ed)?|suspend(s|ed)?|prosecutors?)\b/i,
];
/** "Pares gains", "fails to rally": a good word that is being taken back. */
const TAKEN_BACK =
  /\b(fail(s|ed|ing)? to|par(e|es|ed|ing)|surrender\w*|giv(e|es|ing) (back|up)|gave (back|up)|eras(e|es|ed|ing))\b[^.;,]*?\b(gains?|rall(y|ies)|rebound|recover(y)?|climb|jump|surge|break ?out)\b/gi;

/**
 * The single place where news is labelled. Replace the body to call an AI
 * model; callers only rely on the signature and run on the server.
 */
export async function analyzeSentiment(news: { title: string; summary: string }): Promise<Sentiment> {
  // The headline states the point; the summary only decides when it is unclear.
  for (const raw of [news.title, news.summary]) {
    const text = raw.replace(TAKEN_BACK, "drops");
    const score = UP.filter((r) => r.test(text)).length - DOWN.filter((r) => r.test(text)).length;
    if (score !== 0) return score > 0 ? "up" : "down";
  }
  return "neutral";
}
