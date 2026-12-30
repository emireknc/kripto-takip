import type { NewsItem } from "./types";

/** Headlines about the US economy, which move every coin at once. */
export const ECONOMY =
  /\b(fed|fomc|federal reserve|federal open market|interest rates?|rate (cut|hike)s?|inflation|cpi|pce|payrolls|jobs report|jobless|unemployment|treasury yields?|gdp|tariffs?|recession)\b/i;

/** US authorities. Their decisions reach every coin, but many such headlines are small, so the AI model has to agree. */
const AUTHORITY = /\b(sec|cftc|congress|senate|white house|treasury|supreme court|(clarity|genius) act)\b/i;

/** News for everyone, whatever coin they follow: the US economy, US authorities, or what the AI model found important for the whole market. */
export const isGeneral = (n: NewsItem) => n.ai?.impact === 3 || (ECONOMY.test(n.title) && n.ai?.impact !== 1) || (n.ai?.impact === 2 && AUTHORITY.test(n.title));
