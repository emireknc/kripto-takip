import type { Candle } from "./types";

/** All functions return arrays aligned with the input; NaN until defined. */

export function sma(values: number[], period: number): number[] {
  const out = new Array<number>(values.length).fill(NaN);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

/** EMA seeded with the SMA of the first `period` defined values. */
export function ema(values: number[], period: number): number[] {
  const out = new Array<number>(values.length).fill(NaN);
  const start = values.findIndex((v) => !Number.isNaN(v));
  if (start < 0 || values.length - start < period) return out;
  let prev = 0;
  for (let i = start; i < start + period; i++) prev += values[i];
  prev /= period;
  out[start + period - 1] = prev;
  const k = 2 / (period + 1);
  for (let i = start + period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

/** Wilder's RSI. */
export function rsi(values: number[], period = 14): number[] {
  const out = new Array<number>(values.length).fill(NaN);
  if (values.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = values[i] - values[i - 1];
    if (d > 0) gain += d;
    else loss -= d;
  }
  gain /= period;
  loss /= period;
  const at = () => (gain + loss === 0 ? 50 : (100 * gain) / (gain + loss));
  out[period] = at();
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    gain = (gain * (period - 1) + Math.max(d, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period;
    out[i] = at();
  }
  return out;
}

export function macd(values: number[], fast = 12, slow = 26, signalPeriod = 9) {
  const f = ema(values, fast);
  const s = ema(values, slow);
  const line = values.map((_, i) => f[i] - s[i]);
  const signal = ema(line, signalPeriod);
  const histogram = line.map((v, i) => v - signal[i]);
  return { line, signal, histogram };
}

/** Middle SMA with bands `width` standard deviations away. */
export function bollinger(values: number[], period = 20, width = 2) {
  const middle = sma(values, period);
  const deviation = middle.map((m, i) => {
    if (Number.isNaN(m)) return NaN;
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += (values[j] - m) ** 2;
    return Math.sqrt(sum / period);
  });
  return {
    middle,
    upper: middle.map((m, i) => m + width * deviation[i]),
    lower: middle.map((m, i) => m - width * deviation[i]),
  };
}

/** Volume-weighted average price, restarting every UTC day like Binance's. */
export function vwap(candles: Candle[]): number[] {
  let day = -1;
  let money = 0;
  let volume = 0;
  let complete = false;
  return candles.map((c, i) => {
    const d = Math.floor(c.time / 86_400_000);
    if (d !== day) {
      // A first day that starts mid-way would give a wrong average.
      complete = i > 0 || c.time % 86_400_000 === 0;
      day = d;
      money = volume = 0;
    }
    money += ((c.high + c.low + c.close) / 3) * c.volume;
    volume += c.volume;
    return complete && volume > 0 ? money / volume : NaN;
  });
}

/** Wilder's ATR. */
export function atr(candles: Candle[], period = 14): number[] {
  const out = new Array<number>(candles.length).fill(NaN);
  if (candles.length < period) return out;
  const tr = candles.map((c, i) => {
    if (i === 0) return c.high - c.low;
    const p = candles[i - 1].close;
    return Math.max(c.high - c.low, Math.abs(c.high - p), Math.abs(c.low - p));
  });
  let prev = tr.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = prev;
  for (let i = period; i < candles.length; i++) {
    prev = (prev * (period - 1) + tr[i]) / period;
    out[i] = prev;
  }
  return out;
}
