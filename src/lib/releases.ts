import past from "@/data/pastReleases.json";
import { EVENTS, zonedTime } from "./events";

/** US figures that shake the market at a time known in advance. */
export type ReleaseKind = "cpi" | "jobs" | "fomc";
export const RELEASE_KINDS: ReleaseKind[] = ["cpi", "jobs", "fomc"];

/**
 * Turkish and English name, and how many times its usual size the price movement was in the
 * hour of the release (median of six coins, September 2022 to December 2026).
 */
export const RELEASE_INFO: Record<ReleaseKind, { name: [tr: string, en: string]; typical: number }> = {
  cpi: { name: ["ABD enflasyonu (TÜFE)", "US inflation (CPI)"], typical: 2.1 },
  jobs: { name: ["ABD tarım dışı istihdam", "US jobs report (non-farm payrolls)"], typical: 1.5 },
  fomc: { name: ["Fed faiz kararı", "Fed interest rate decision"], typical: 2.5 },
};

export interface Release {
  kind: ReleaseKind;
  /** ms since epoch */
  time: number;
}

/** How the calendar in events.json names them. */
const NAMES: [string, ReleaseKind][] = [
  ["TÜFE", "cpi"],
  ["tarım dışı istihdam", "jobs"],
  ["Fed faiz", "fomc"],
];

export const RELEASES: Release[] = [
  ...RELEASE_KINDS.flatMap((kind) =>
    past[kind].dates.map((date) => ({ kind, time: zonedTime(date, past[kind].time, "America/New_York") })),
  ),
  ...EVENTS.flatMap(({ name, time }) => {
    const kind = NAMES.find(([part]) => name.includes(part))?.[1];
    return kind ? [{ kind, time }] : [];
  }),
].sort((a, b) => a.time - b.time);
