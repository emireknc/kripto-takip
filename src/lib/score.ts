import { SCORE, SCORE_WEIGHTS } from "@/config/analysis";
import { ema, macd, rsi, sma } from "./indicators";
import type { Levels } from "./levels";
import type { Candle, Direction, OiPoint } from "./types";

export type ComponentKey = keyof typeof SCORE_WEIGHTS;

export const COMPONENT_NAMES: Record<ComponentKey, string> = {
  trend: "Trend",
  momentum: "Momentum",
  higherTrend: "Üst zaman dilimi",
  volume: "Hacim onayı",
  openInterest: "Açık pozisyon",
  crowd: "Funding ve long/short oranı",
};

/** value is -1..+1; null means the data needed is not available. */
export interface Reading {
  value: number;
  reason: string;
}

export interface ScoreComponent extends Reading {
  key: ComponentKey;
  /** Weight after redistribution. All weights sum to 100. */
  weight: number;
  contribution: number;
}

export interface Score {
  total: number;
  direction: Direction;
  components: ScoreComponent[];
  missing: ComponentKey[];
}

const clamp = (v: number, lo = -1, hi = 1) => Math.min(hi, Math.max(lo, v));

export interface Series {
  candles: Candle[];
  ema20: number[];
  ema50: number[];
  ema200: number[];
  rsi: number[];
  histogram: number[];
  volumeAvg: number[];
}

export function prepare(candles: Candle[]): Series {
  const closes = candles.map((c) => c.close);
  return {
    candles,
    ema20: ema(closes, 20),
    ema50: ema(closes, 50),
    ema200: ema(closes, 200),
    rsi: rsi(closes, SCORE.rsiPeriod),
    histogram: macd(closes).histogram,
    volumeAvg: sma(
      candles.map((c) => c.volume),
      SCORE.volumeBaseline,
    ),
  };
}

/** Each reading at index i uses only candles 0..i. */
export function trendAt(s: Series, i: number): Reading | null {
  if (i < 0 || Number.isNaN(s.ema50[i] ?? NaN)) return null;
  const close = s.candles[i].close;
  const checks = [Math.sign(close - s.ema20[i]), Math.sign(s.ema20[i] - s.ema50[i])];
  const has200 = !Number.isNaN(s.ema200[i]);
  if (has200) checks.push(Math.sign(s.ema50[i] - s.ema200[i]), Math.sign(close - s.ema200[i]));
  const value = checks.reduce((a, b) => a + b, 0) / checks.length;
  const suffix = has200 ? "" : " (EMA 200 için yeterli mum yok)";
  let reason: string;
  if (value === 1) reason = `Fiyat ve ortalamalar yukarı dizili${suffix}.`;
  else if (value === -1) reason = `Fiyat ve ortalamalar aşağı dizili${suffix}.`;
  else if (value > 0) reason = `Ortalamalar çoğunlukla yukarı, dizilim tam değil${suffix}.`;
  else if (value < 0) reason = `Ortalamalar çoğunlukla aşağı, dizilim tam değil${suffix}.`;
  else reason = `Ortalamalar karışık, net trend yok${suffix}.`;
  return { value, reason };
}

export function momentumAt(s: Series, i: number): Reading | null {
  const r = s.rsi[i] ?? NaN;
  const h = s.histogram[i] ?? NaN;
  const prev = s.histogram[i - 1] ?? NaN;
  if ([r, h, prev].some(Number.isNaN)) return null;
  let rsiPart = clamp((r - 50) / 20);
  let note = "";
  if (r >= SCORE.rsiOverbought) {
    rsiPart = 0;
    note = ", aşırı alım bölgesinde";
  } else if (r <= SCORE.rsiOversold) {
    rsiPart = 0;
    note = ", aşırı satım bölgesinde";
  }
  const growing = Math.abs(h) >= Math.abs(prev) && Math.sign(h) === Math.sign(prev);
  const macdPart = Math.sign(h) * (growing ? 1 : 0.5);
  const macdText = h === 0 ? "MACD nötr" : `MACD ${h > 0 ? "pozitif" : "negatif"}, ${growing ? "güçleniyor" : "güç kaybediyor"}`;
  return { value: (rsiPart + macdPart) / 2, reason: `RSI ${r.toFixed(0)}${note}; ${macdText}.` };
}

export function volumeAt(s: Series, i: number): Reading | null {
  const n = SCORE.volumeRecent;
  const base = s.volumeAvg[i - n] ?? NaN;
  if (Number.isNaN(base) || base <= 0) return null;
  let recent = 0;
  for (let j = i - n + 1; j <= i; j++) recent += s.candles[j].volume;
  const ratio = recent / n / base;
  const move = Math.sign(s.candles[i].close - s.candles[i - n].close);
  const strength = clamp((ratio - 0.8) / 0.7, 0, 1);
  const dir = move > 0 ? "Yükseliş" : move < 0 ? "Düşüş" : "Yatay hareket";
  const reason =
    strength === 0 || move === 0
      ? `Son hareketin arkasında hacim yok (ortalamanın ${ratio.toFixed(1)} katı).`
      : `${dir} ortalamanın ${ratio.toFixed(1)} katı hacimle geliyor.`;
  return { value: move * strength || 0, reason };
}

/**
 * Both changes are measured between the same two moments. An OI snapshot at
 * time t lines up with the candle that closed just before t. The newest
 * snapshot is often published late, so up to two candles of lag is accepted.
 */
export function openInterestReading(candles: Candle[], oi: OiPoint[] | null): Reading | null {
  const n = SCORE.oiLookback;
  if (!oi || !candles.length) return null;
  const last = candles.length - 1;
  const end = candles[last].closeTime + 1;
  const point = oi.findLast((p) => p.time <= end);
  if (!point) return null;
  const i = candles.findLastIndex((c) => c.closeTime + 1 === point.time);
  if (i < n || last - i > 2) return null;
  const before = oi.find((p) => p.time === candles[i - n].closeTime + 1);
  if (!before) return null;
  const oiPct = (point.value / before.value - 1) * 100;
  const move = candles[i].close - candles[i - n].close;
  if (!Number.isFinite(oiPct)) return null;
  const pct = `%${Math.abs(oiPct).toFixed(1)}`;
  if (Math.abs(oiPct) < SCORE.oiFlatPct || move === 0)
    return { value: 0, reason: "Açık pozisyon neredeyse değişmedi, belirgin sinyal yok." };
  if (oiPct > 0)
    return move > 0
      ? { value: 1, reason: `Fiyat yükselirken açık pozisyon ${pct} arttı, yeni alıcı girişi var.` }
      : { value: -1, reason: `Fiyat düşerken açık pozisyon ${pct} arttı, yeni satıcı girişi var.` };
  return move > 0
    ? { value: 0.3, reason: `Yükselişte açık pozisyon ${pct} azaldı, hareket short kapanışlarından geliyor.` }
    : { value: -0.3, reason: `Düşüşte açık pozisyon ${pct} azaldı, hareket long kapanışlarından geliyor.` };
}

export interface CrowdInput {
  /** Funding rate normalised to 8 hours, as a fraction. */
  funding8h: number | null;
  /** Long/short account ratio history, oldest first. */
  ratios: number[] | null;
}

/** Contrarian: only extremes count. */
export function crowdReading({ funding8h, ratios }: CrowdInput): Reading | null {
  const parts: number[] = [];
  const texts: string[] = [];
  if (funding8h !== null) {
    const pct = funding8h * 100;
    const v = pct >= SCORE.fundingHighPct ? -1 : pct <= SCORE.fundingLowPct ? 1 : 0;
    parts.push(v);
    texts.push(
      v < 0 ? "Funding aşırı yüksek, longlar kalabalık" : v > 0 ? "Funding aşırı negatif, shortlar kalabalık" : "Funding normal",
    );
  }
  if (ratios && ratios.length >= 30) {
    const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    const sd = Math.sqrt(ratios.reduce((a, b) => a + (b - mean) ** 2, 0) / ratios.length);
    const last = ratios[ratios.length - 1];
    const z = sd > 0 ? (last - mean) / sd : 0;
    const v = z >= SCORE.ratioExtremeZ ? -1 : z <= -SCORE.ratioExtremeZ ? 1 : 0;
    parts.push(v);
    texts.push(
      `long/short oranı ${last.toFixed(2)}, ${v < 0 ? "alışılmadık yüksek" : v > 0 ? "alışılmadık düşük" : "olağan aralıkta"}`,
    );
  }
  if (!parts.length) return null;
  const text = texts.join("; ");
  return {
    value: parts.reduce((a, b) => a + b, 0) / parts.length,
    reason: text.charAt(0).toLocaleUpperCase("tr") + text.slice(1) + ".",
  };
}

export function directionOf(total: number): Direction {
  if (total >= SCORE.longThreshold) return "long";
  if (total <= SCORE.shortThreshold) return "short";
  return "neutral";
}

/** Combines readings; the weight of missing ones is spread over the rest. */
export function combine(readings: Partial<Record<ComponentKey, Reading | null>>): Score | null {
  const keys = Object.keys(SCORE_WEIGHTS) as ComponentKey[];
  const present = keys.filter((k) => readings[k]);
  const sum = present.reduce((a, k) => a + SCORE_WEIGHTS[k], 0);
  if (!sum) return null;
  const components = present.map((key) => {
    const r = readings[key]!;
    const weight = (SCORE_WEIGHTS[key] / sum) * 100;
    return { key, ...r, weight, contribution: weight * r.value };
  });
  // Rounded before classifying so the label always matches the number shown.
  const total = Math.round(components.reduce((a, c) => a + c.contribution, 0)) || 0;
  return { total, direction: directionOf(total), components, missing: keys.filter((k) => !readings[k]) };
}

/** Nearest zone against the current lean: far edge of support, or of resistance. */
export function invalidation(direction: Direction, levels: Levels, price: number): { below?: number; above?: number } {
  const lows = levels.supports.map((z) => z.low).filter((p) => p < price);
  const highs = levels.resistances.map((z) => z.high).filter((p) => p > price);
  const below = direction !== "short" && lows.length ? Math.max(...lows) : undefined;
  const above = direction !== "long" && highs.length ? Math.min(...highs) : undefined;
  return { below, above };
}
