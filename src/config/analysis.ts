/** Every weight and threshold used by the analysis lives here. */
export const SCORE_WEIGHTS = {
  trend: 30,
  momentum: 20,
  higherTrend: 20,
  volume: 10,
  openInterest: 10,
  crowd: 10,
} as const;

export const SCORE = {
  longThreshold: 30,
  shortThreshold: -30,
  rsiPeriod: 14,
  rsiOverbought: 75,
  rsiOversold: 25,
  /** Candles compared for price direction in the volume component. */
  volumeRecent: 3,
  volumeBaseline: 20,
  /** Number of candles over which open interest and price changes are compared. */
  oiLookback: 8,
  /** Open interest changes smaller than this (in %) count as flat. */
  oiFlatPct: 0.3,
  /** Funding rates, normalised to 8 hours, in %. */
  fundingHighPct: 0.05,
  fundingLowPct: -0.03,
  /** Long/short ratio is "extreme" relative to its own recent history. */
  ratioExtremeZ: 2,
} as const;

export const LEVELS = {
  swingWidth: 3,
  mergeAtr: 0.5,
  perSide: 3,
} as const;

/** When a coin counts as standing at a level: touches needed, and distance in ATR. */
/** `nearAtr`: how far a coin that is on its way to a level may still be; `lookback`: candles that show it is on its way. */
export const SCAN = { minTouches: 3, reachAtr: 0.5, nearAtr: 1.5, lookback: 3 } as const;

export const LIQUIDATION = {
  /** Share of new positions assumed at each leverage. An assumption, not data. */
  leverages: [
    { x: 10, share: 0.3 },
    { x: 25, share: 0.3 },
    { x: 50, share: 0.25 },
    { x: 100, share: 0.15 },
  ],
  maintenanceRate: 0.005,
  bins: 80,
  /** Zones further than this from the price are not drawn. */
  maxDistance: 0.15,
} as const;

/** Binance USDT-M taker fee for a regular (VIP 0) account, per side. */
export const TAKER_FEE = 0.0005;

export const BACKTEST = {
  candles: 6000,
  warmup: 200,
} as const;

/** Learned suggestions: how much history is used and what counts as evidence. */
export const LEARN = {
  candles: 9000,
  warmup: 220,
  /** Target and stop distance in ATR, and the longest holding time in candles. */
  targetAtr: 3,
  stopAtr: 2,
  maxHold: 48,
  /** Share of history used for learning; the rest is only used for the exam. */
  trainShare: 0.7,
  /** Required probability above break-even before a trade counts as a signal. */
  margin: 0.03,
  /** Fewest exam trades, and standard errors the average must stay above zero. */
  minTrades: 20,
  confidence: 1.64,
  /** Horizons in candles for the expected price range, which should hold this often. */
  horizons: [4, 16, 48],
  /**
   * Candle length whose price ranges keep the simpler ATR. On 15m, ranges with fully
   * learned volatility held 77.5% of the time instead of 80%.
   */
  atrRanges: 900_000,
  coverage: 0.8,
} as const;

/**
 * Spans of the risk calculator's touch chances, for trades held an hour or a few.
 * Always learned from 15m candles, whatever the chart shows; the exam is in README.md.
 */
export const HOLD = { tf: "15m", hours: [1, 2, 4] } as const;

/**
 * Forecast paths from similar moments in the coin's past. Settings were chosen on
 * 2026-12-24 on an older period; none of them could tell the direction.
 */
export const FORECAST = {
  /** Candles compared for similarity, and how many similar moments are used. */
  look: 96,
  matches: 25,
  /** Candles drawn ahead. */
  horizon: 24,
  /** Past forecasts checked against what really happened. */
  exams: 90,
  coverage: 0.8,
} as const;
