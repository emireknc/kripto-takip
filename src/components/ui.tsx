"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { serverNow } from "@/lib/binance/api";
import type { Direction } from "@/lib/types";

export const DIRECTION_LABEL: Record<Direction, string> = {
  long: "Long ağırlıklı",
  short: "Short ağırlıklı",
  neutral: "Nötr",
};

const TONE: Record<Direction, string> = {
  long: "bg-up/15 text-up",
  short: "bg-down/15 text-down",
  neutral: "bg-raised text-muted",
};

export function DirectionBadge({
  direction,
  score,
  compact,
}: {
  direction: Direction;
  score?: number;
  /** Hides the number on phones. */
  compact?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold ${TONE[direction]}`}
    >
      {DIRECTION_LABEL[direction]}
      {score !== undefined && (
        <span className={`num font-normal ${compact ? "max-sm:hidden" : ""}`}>{score > 0 ? `+${score}` : score}</span>
      )}
    </span>
  );
}

export function Panel({
  title,
  note,
  action,
  children,
  className = "",
}: {
  title: string;
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-lg border border-line bg-panel ${className}`}>
      <header className="flex min-h-11 items-center gap-2 border-b border-line px-3 py-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
          <h2 className="font-semibold">{title}</h2>
          {note && <span className="text-xs text-muted">{note}</span>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </header>
      {children}
    </section>
  );
}

export function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="group relative">
      <summary aria-label={label} title={label} className="btn-icon list-none text-sm [&::-webkit-details-marker]:hidden">
        <span className="flex size-5 items-center justify-center rounded-full border border-muted text-xs">i</span>
      </summary>
      <div className="absolute right-0 z-20 mt-1 w-72 space-y-2 rounded-lg border border-line bg-raised p-3 text-sm shadow-xl">
        {children}
      </div>
    </details>
  );
}

export function Message({ children, error }: { children: ReactNode; error?: boolean }) {
  return <p className={`p-3 text-sm ${error ? "text-warn" : "text-muted"}`}>{children}</p>;
}

let now = 0;
const subscribers = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

/** Binance time, updated every second; 0 while rendering on the server. */
export function useNow(): number {
  return useSyncExternalStore(
    (fn) => {
      subscribers.add(fn);
      timer ??= setInterval(() => {
        now = serverNow();
        subscribers.forEach((s) => s());
      }, 1000);
      return () => {
        subscribers.delete(fn);
        if (!subscribers.size) {
          clearInterval(timer);
          timer = undefined;
        }
      };
    },
    () => (now ||= serverNow()),
    () => 0,
  );
}
