import type { Lang } from "./lang";
import type { ReleaseKind } from "./releases";

/** One published number: what was expected, what it was before, what it turned out to be. */
export interface Figure {
  name: string;
  expected?: string;
  previous?: string;
  actual?: string;
}

/** One entry of Forex Factory's public weekly calendar. */
export interface WeekEntry {
  title: string;
  country: string;
  date: string;
  impact: string;
  forecast: string;
  previous: string;
}

/** Turkish and English names of the numbers in each release, by their name in the weekly calendar. */
const PARTS: Record<ReleaseKind, [title: string, tr: string, en: string][]> = {
  cpi: [
    ["CPI m/m", "Aylık enflasyon", "Inflation, month"],
    ["Core CPI m/m", "Çekirdek, aylık", "Core, month"],
    ["CPI y/y", "Yıllık enflasyon", "Inflation, year"],
  ],
  jobs: [
    ["Non-Farm Employment Change", "Yeni istihdam", "New jobs"],
    ["Unemployment Rate", "İşsizlik oranı", "Unemployment rate"],
  ],
  fomc: [["Federal Funds Rate", "Faiz (üst sınır)", "Rate (upper limit)"]],
};

export const figuresOf = (kind: ReleaseKind, week: WeekEntry[], actual: Record<string, string>, lang: Lang = "tr"): Figure[] =>
  PARTS[kind].flatMap(([title, tr, en]) => {
    const entry = week.find((e) => e.country === "USD" && e.title === title);
    const figure = {
      name: lang === "en" ? en : tr,
      ...(entry?.forecast && { expected: entry.forecast }),
      ...(entry?.previous && { previous: entry.previous }),
      ...(actual[title] && { actual: actual[title] }),
    };
    return figure.expected || figure.previous || figure.actual ? [figure] : [];
  });

const number = (s?: string) => (s && /^-?[\d.]+[%K]?$/.test(s) ? parseFloat(s) : NaN);

/**
 * The usual reading: higher inflation or interest than expected weighs on coins, lower helps. Employment is read
 * both ways, so it gets no side. A general rule, not a forecast.
 */
export function surprise(kind: ReleaseKind, figures: Figure[]): "up" | "down" | "neutral" | null {
  const known = figures.filter((f) => !Number.isNaN(number(f.actual)) && !Number.isNaN(number(f.expected)));
  if (!known.length) return null;
  if (kind === "jobs") return "neutral";
  const gap = Math.sign(known.reduce((sum, f) => sum + Math.sign(+(number(f.actual) - number(f.expected)).toFixed(4)), 0));
  return gap > 0 ? "down" : gap < 0 ? "up" : "neutral";
}

const week = "https://nfs.faireconomy.media/ff_calendar_thisweek.json";

export async function loadWeek(): Promise<WeekEntry[]> {
  const res = await fetch(week, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`Weekly calendar ${res.status}`);
  const list: unknown = await res.json();
  if (!Array.isArray(list)) throw new Error("Weekly calendar: not a list");
  return list.filter((e): e is WeekEntry =>
    ["title", "country", "date", "impact", "forecast", "previous"].every((k) => typeof e?.[k] === "string"),
  );
}

interface Series {
  seriesID: string;
  data: { year: string; period: string; value: string }[];
}

const SERIES = { cpi: "CUSR0000SA0", core: "CUSR0000SA0L1E", yearly: "CUUR0000SA0", jobs: "CES0000000001", rate: "LNS14000000" };

/** The numbers of the month before the release, or {} while the statistics office does not have them yet. */
export function readLabor(kind: "cpi" | "jobs", series: Series[], release: number): Record<string, string> {
  const month = new Date(release);
  const at = (id: string, back: number) => {
    const d = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() - 1 - back, 1));
    const period = `M${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const row = series.find((s) => s.seriesID === id)?.data.find((x) => x.year === String(d.getUTCFullYear()) && x.period === period);
    return row ? parseFloat(row.value) : NaN;
  };
  const change = (id: string, back: number) => `${((at(id, 0) / at(id, back) - 1) * 100).toFixed(1).replace(/^-0\.0$/, "0.0")}%`;
  const found =
    kind === "cpi"
      ? { "CPI m/m": change(SERIES.cpi, 1), "Core CPI m/m": change(SERIES.core, 1), "CPI y/y": change(SERIES.yearly, 12) }
      : {
          "Non-Farm Employment Change": `${Math.round(at(SERIES.jobs, 0) - at(SERIES.jobs, 1))}K`,
          "Unemployment Rate": `${at(SERIES.rate, 0).toFixed(1)}%`,
        };
  return Object.fromEntries(Object.entries(found).filter(([, v]) => !v.includes("NaN")));
}

/** "4 to 4-1/4 percent" gives 4.25%: the upper end, which is what the calendars quote. */
export function readFed(html: string): Record<string, string> {
  const text = html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/[‑–]/g, "-").replace(/\s+/g, " ");
  const upper = /target range for the federal funds rate.{0,60}?\bto [\d/-]+ to ([\d/-]+) percent|target range for the federal funds rate at [\d/-]+ to ([\d/-]+) percent/i.exec(text);
  const [, whole, top, bottom] = /^(\d+)(?:-(\d)\/(\d))?$/.exec(upper?.[1] ?? upper?.[2] ?? "") ?? [];
  return whole ? { "Federal Funds Rate": `${(+whole + (top ? +top / +bottom : 0)).toFixed(2)}%` } : {};
}

/** Published numbers, from the offices themselves. Asked often only in the first hours after the release. */
export async function loadActual(kind: ReleaseKind, release: number, now: number): Promise<Record<string, string>> {
  const cache = { next: { revalidate: now - release < 2 * 3_600_000 ? 600 : 6 * 3_600_000 }, signal: AbortSignal.timeout(10_000) };
  if (kind === "fomc") {
    const day = new Date(release).toISOString().slice(0, 10).replaceAll("-", "");
    const res = await fetch(`https://www.federalreserve.gov/newsevents/pressreleases/monetary${day}a.htm`, cache);
    return res.ok ? readFed(await res.text()) : {};
  }
  const ids = kind === "cpi" ? [SERIES.cpi, SERIES.core, SERIES.yearly] : [SERIES.jobs, SERIES.rate];
  const series = await Promise.all(
    ids.map(async (id): Promise<Series[]> => {
      const res = await fetch(`https://api.bls.gov/publicAPI/v1/timeseries/data/${id}`, cache);
      if (!res.ok) throw new Error(`BLS ${res.status}`);
      return ((await res.json()) as { Results?: { series?: Series[] } }).Results?.series ?? [];
    }),
  );
  return readLabor(kind, series.flat(), release);
}
