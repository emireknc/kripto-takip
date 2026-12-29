import type { Coin } from "@/lib/types";

/** Address of the shared record. Not a secret; the key in SUPABASE_SECRET_KEY is. */
export const SUPABASE_URL = process.env.SUPABASE_URL ?? "https://aowunqjrmrevewhoeoor.supabase.co";

const coin = (base: string, decimals: number): Coin => ({ id: `${base}USDT`, base, market: "futures", decimals });

/**
 * What the server writes down by itself. Each coin takes about 4 s of processor time
 * per run, and Vercel's free plan includes about 4 hours a month: 8 coins every 4 hours use half.
 */
export const SERVER_RECORD = {
  tf: "1h",
  everyMs: 4 * 3_600_000,
  coins: [
    coin("BTC", 1),
    coin("ETH", 2),
    coin("SOL", 2),
    coin("BNB", 2),
    coin("XRP", 4),
    coin("DOGE", 5),
    coin("ADA", 4),
    coin("AVAX", 3),
  ],
  /** Estimates sent to the page, newest first; about four weeks. */
  shown: 2000,
} as const;

/** Written every night by .github/workflows/shadow.yml. */
export const SHADOW_MODEL_URL = "https://raw.githubusercontent.com/emireknc/kripto-takip/shadow-model/model.json";
/** Finished live estimates of that model in its summary: about three weeks. */
export const SHADOW_SHOWN = 3000;
