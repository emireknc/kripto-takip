import names from "@/data/coinNames.json";

const NAMES: Record<string, string[]> = names;

/**
 * Symbols that are also words or common abbreviations. For these, and for any
 * coin without a known name, a bare "ONE" in a headline is not enough.
 */
const AMBIGUOUS = new Set([
  "ONE",
  "GAS",
  "LINK",
  "NEAR",
  "OP",
  "TRUMP",
  "SAND",
  "HYPE",
  "DASH",
  "UNI",
  "DOT",
  "COMP",
  "RENDER",
  "ENS",
  "ATOM",
  "ICP",
  "FIL",
  "CAKE",
  "POL",
  "VIRTUAL",
  "EIGEN",
  "TIA",
  "ZK",
  "TON",
  "APT",
  "SEI",
  "ASTER",
]);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const cache = new Map<string, RegExp>();

function pattern(base: string): RegExp {
  let re = cache.get(base);
  if (re) return re;
  const symbol = base.replace(/^(1000000|1000|1M)(?=\D)/, "");
  const s = escape(symbol);
  // Unambiguous forms: $ONE, (ONE), ONE/USDT, ONEUSDT, "token, ONE", "ONE token".
  const parts = [`\\$${s}(?![\\w])`, `\\(${s}\\)`, `(?<!\\w)${s}(?:/|-)?USDT?(?!\\w)`, `\\b(?:token|coin),? ${s}(?!\\w)`, `(?<![\\w$])${s} (?:token|coin)\\b`];
  const known = NAMES[symbol];
  if (known) {
    // "Bitcoin" must not match inside "Bitcoin Cash", nor "Ethereum" in "Ethereum Classic".
    parts.push(...known.map((n) => `(?<!\\w)${escape(n)}(?!\\w)(?! (?:Cash|Classic|Name Service)\\b)`));
    if (!AMBIGUOUS.has(symbol)) parts.push(`(?<![\\w$])${s}(?!\\w)`);
  }
  re = new RegExp(parts.join("|"), "u");
  cache.set(base, re);
  return re;
}

/** Case-sensitive on purpose: "near" and "one" are ordinary words. */
export const mentions = (base: string, text: string) => pattern(base).test(text);
