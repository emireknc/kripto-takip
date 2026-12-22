/** Dollar amounts in the number style of the Binance app: $44,850.10 */
export const price = (v: number, decimals: number) =>
  `$${v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;

export const signed = (v: number, digits = 2) => `${v > 0 ? "+" : ""}${v.toFixed(digits)}`;
export const percent = (v: number, digits = 2) => `${signed(v, digits)}%`;

export function usd(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)} Mr`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(2)} Mn`;
  if (a >= 1e3) return `$${(v / 1e3).toFixed(1)} bin`;
  return `$${v.toFixed(0)}`;
}

const TZ = "Europe/Istanbul";
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("tr-TR", { timeZone: TZ, ...o });
const clockFmt = fmt({ hour: "2-digit", minute: "2-digit", second: "2-digit" });
const shortFmt = fmt({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dayFmt = fmt({ day: "numeric", month: "short", year: "numeric" });
const eventFmt = fmt({ day: "numeric", month: "long", weekday: "short", hour: "2-digit", minute: "2-digit" });

export const clock = (t: number) => clockFmt.format(t);
export const dateTime = (t: number) => shortFmt.format(t);
export const day = (t: number) => dayFmt.format(t);
export const eventTime = (t: number) => eventFmt.format(t);

export function countdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}

export function ago(t: number, now: number): string {
  const m = Math.floor((now - t) / 60_000);
  if (m < 1) return "az önce";
  if (m < 60) return `${m} dk önce`;
  if (m < 1440) return `${Math.floor(m / 60)} sa önce`;
  return `${Math.floor(m / 1440)} gün önce`;
}
