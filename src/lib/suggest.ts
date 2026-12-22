import type { Direction } from "./types";

/** A coin page opened in this browser, with the 15m label at that moment. */
export interface Visit {
  id: string;
  direction: Direction;
  time: number;
}

export interface Candidate {
  id: string;
  score: number;
  direction: Direction;
}

const WINDOW_MS = 7 * 86_400_000;
const MIN_VISITS = 3;
const MIN_SHARE = 0.6;

/** The side the visitor mostly looks at, or null when there is no clear habit. */
export function habit(visits: Visit[], now: number): "long" | "short" | null {
  const recent = visits.filter((v) => now - v.time < WINDOW_MS);
  if (recent.length < MIN_VISITS) return null;
  for (const side of ["long", "short"] as const)
    if (recent.filter((v) => v.direction === side).length / recent.length >= MIN_SHARE) return side;
  return null;
}

/** Strongest scores first; limited to the usual side when there is one. */
export function suggest(candidates: Candidate[], side: "long" | "short" | null, limit = 5): Candidate[] {
  return candidates
    .filter((c) => (side ? c.direction === side : c.direction !== "neutral"))
    .sort((a, b) => Math.abs(b.score) - Math.abs(a.score))
    .slice(0, limit);
}
