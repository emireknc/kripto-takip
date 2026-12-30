import { language, say } from "./lang";

/** Dollar amounts in the number style of the Binance app: $44,850.10 */
export const price = (v: number, decimals: number) =>
  `$${v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;

export const signed = (v: number, digits = 2) => `${v > 0 ? "+" : ""}${v.toFixed(digits)}`;
export const percent = (v: number, digits = 2) => `${signed(v, digits)}%`;

export function usd(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}${say(" Mr", "B")}`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(2)}${say(" Mn", "M")}`;
  if (a >= 1e3) return `$${(v / 1e3).toFixed(1)}${say(" bin", "K")}`;
  return `$${v.toFixed(0)}`;
}

/** A share of 100 the way each language writes it. */
export const pct = (v: number | string) => say(`%${v}`, `${v}%`);

/** Turkish time in Turkish; the visitor's own time in English. */
function fmt(o: Intl.DateTimeFormatOptions) {
  const tr = new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", ...o });
  let en: Intl.DateTimeFormat | undefined;
  return (time: number) => (language.get() === "en" ? (en ??= new Intl.DateTimeFormat("en-GB", o)) : tr).format(time);
}
export const clock = fmt({ hour: "2-digit", minute: "2-digit", second: "2-digit" });
export const dateTime = fmt({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const day = fmt({ day: "numeric", month: "short", year: "numeric" });
export const eventTime = fmt({ day: "numeric", month: "long", weekday: "short", hour: "2-digit", minute: "2-digit" });

export function countdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}

export function ago(t: number, now: number): string {
  const m = Math.floor((now - t) / 60_000);
  if (m < 1) return say("az önce", "just now");
  if (m < 60) return say(`${m} dk önce`, `${m} min ago`);
  if (m < 1440) return say(`${Math.floor(m / 60)} sa önce`, `${Math.floor(m / 60)} h ago`);
  return say(`${Math.floor(m / 1440)} gün önce`, `${Math.floor(m / 1440)} d ago`);
}
