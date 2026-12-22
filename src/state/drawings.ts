import type { Drawing, Tool } from "@/lib/drawings";
import { createPersistentStore, createStore } from "@/lib/store";

/** Drawings by coin. Saved on every change and shown on all timeframes. */
export const drawings = createPersistentStore<Record<string, Drawing[]>>("drawings.v1", {}, (raw) =>
  raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, Drawing[]>) : {},
);

const EMPTY: Drawing[] = [];
export const drawingsOf = (id: string) => drawings.get()[id] ?? EMPTY;

export interface DrawingUi {
  tool: Tool | null;
  selected: string | null;
  color: string;
  width: number;
  /** Snap to the open, high, low or close of the candle. */
  magnet: boolean;
  hidden: boolean;
}

export const COLORS = ["#6ea8fe", "#2ebd85", "#f6465d", "#f0b04a", "#c792ea", "#dde3ec"];

export const drawingUi = createStore<DrawingUi>({
  tool: null,
  selected: null,
  color: COLORS[0],
  width: 2,
  magnet: false,
  hidden: false,
});
export const setUi = (patch: Partial<DrawingUi>) => drawingUi.set((p) => ({ ...p, ...patch }));

const history = new Map<string, Drawing[][]>();
/** Number of steps that can be undone, by coin. */
export const undoSteps = createStore<Record<string, number>>({});

function commit(id: string, next: Drawing[], remember = true) {
  const steps = history.get(id) ?? [];
  if (remember) {
    steps.push(drawingsOf(id));
    if (steps.length > 50) steps.shift();
    history.set(id, steps);
  }
  drawings.set((p) => ({ ...p, [id]: next }));
  undoSteps.set((p) => ({ ...p, [id]: steps.length }));
}

let askedToKeep = false;

export function addDrawing(id: string, d: Drawing) {
  commit(id, [...drawingsOf(id), d]);
  if (askedToKeep || typeof navigator === "undefined") return;
  askedToKeep = true;
  // Asks the browser not to clear this site's data when space runs low.
  navigator.storage?.persist?.().catch(() => {});
}

export const updateDrawing = (id: string, d: Drawing) =>
  commit(
    id,
    drawingsOf(id).map((x) => (x.id === d.id ? d : x)),
  );

export function deleteDrawing(id: string, drawingId: string) {
  commit(
    id,
    drawingsOf(id).filter((x) => x.id !== drawingId),
  );
  setUi({ selected: null });
}

export function clearDrawings(id: string) {
  commit(id, []);
  setUi({ selected: null });
}

export function undo(id: string) {
  const previous = history.get(id)?.pop();
  if (!previous) return;
  commit(id, previous, false);
  setUi({ selected: null });
}
