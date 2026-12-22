import { createPersistentStore, createStore } from "@/lib/store";
import type { Direction } from "@/lib/types";

export interface PriceAlert {
  key: string;
  id: string;
  price: number;
  /** Fires when the price rises to, or falls to, the target. */
  when: "above" | "below";
}

export const alerts = createPersistentStore<PriceAlert[]>("alerts.v1", [], (raw) => (Array.isArray(raw) ? raw : []));

export const addAlert = (id: string, target: number, current: number) =>
  alerts.set((p) => [...p, { key: `${Date.now()}-${p.length}`, id, price: target, when: target >= current ? "above" : "below" }]);

export const removeAlert = (key: string) => alerts.set((p) => p.filter((a) => a.key !== key));

export const isHit = (a: PriceAlert, price: number) => (a.when === "above" ? price >= a.price : price <= a.price);

/**
 * Labels that differ from the last ones seen. Updates `seen`; a coin's first
 * label is remembered without counting as a change.
 */
export function directionChanges(seen: Map<string, Direction>, ids: string[], read: (id: string) => Direction | undefined) {
  const changes: { id: string; from: Direction; to: Direction }[] = [];
  for (const id of ids) {
    const to = read(id);
    if (!to) continue;
    const from = seen.get(id);
    seen.set(id, to);
    if (from && from !== to) changes.push({ id, from, to });
  }
  return changes;
}

export interface Toast {
  key: number;
  title: string;
  body: string;
}
export const toasts = createStore<Toast[]>([]);
let nextToast = 0;
export const dismissToast = (key: number) => toasts.set((p) => p.filter((t) => t.key !== key));

/** Always shows an in-page message; adds a browser notification when allowed. */
export async function notify(title: string, body: string) {
  const key = nextToast++;
  toasts.set((p) => [...p.slice(-3), { key, title, body }]);
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    // Android Chrome only allows notifications through a service worker.
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg?.active) await reg.showNotification(title, { body });
    else new Notification(title, { body });
  } catch {
    // The in-page message is already visible.
  }
}
