import type { Coin } from "./types";

/** Exact match first, then prefix, then anywhere; busier markets win ties. */
export function searchCoins(list: Coin[], query: string, volume: (id: string) => number, limit = 30): Coin[] {
  // toUpperCase, not tr locale: "i" must become "I" to match symbols.
  const q = query.trim().toUpperCase().replace(/İ/g, "I").replace(/[\s/]/g, "");
  if (!q) return [];
  const rank = (c: Coin) => {
    if (c.base === q || c.id === q) return 0;
    if (c.base.startsWith(q)) return 1;
    if (c.id.startsWith(q)) return 2;
    return c.base.includes(q) ? 3 : -1;
  };
  return list
    .map((c) => ({ c, r: rank(c), v: volume(c.id) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || b.v - a.v)
    .slice(0, limit)
    .map((x) => x.c);
}
