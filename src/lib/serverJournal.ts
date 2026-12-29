import { follow } from "./follow";
import { newer, type Trade } from "./journal";
import { db, PAGE } from "./supabase";

/** Limits that keep the free database from filling up. */
const MOST = { perCode: PAGE, all: 50_000, followed: 100 };
/** A trade looked at this recently is left alone, so extra calls of the open address cost next to nothing. */
const REST_MS = 10 * 60_000;

interface Row {
  id: string;
  removed: boolean;
  data: Trade;
}

const row = (code: string, id: string, data: Trade | null) => ({
  code,
  id,
  done: !data || (data.status !== "waiting" && data.status !== "open"),
  removed: !data,
  data: data ?? {},
  updated_at: new Date().toISOString(),
});

export class JournalFull extends Error {}

/** Merges one person's trades with the stored ones and returns the result. Nothing is stored when a limit is hit. */
export async function syncTrades(code: string, trades: Trade[], removed: string[]): Promise<Trade[]> {
  const stored = (await (await db(`trades?select=id,removed,data&code=eq.${code}&limit=${PAGE}`)).json()) as Row[];
  const byId = new Map(stored.map((r) => [r.id, r]));
  const writes = new Map<string, ReturnType<typeof row>>();
  let added = 0;
  for (const t of trades) {
    const old = byId.get(t.id);
    if (old?.removed) continue;
    const best = old ? newer(old.data, t) : t;
    if (best === old?.data) continue;
    if (!old) added++;
    // Browsers drop the context once it is stored, so an update arrives without it.
    const data = { ...best, context: old?.data.context ?? best.context };
    byId.set(t.id, { id: t.id, removed: false, data });
    writes.set(t.id, row(code, t.id, data));
  }
  for (const id of removed) {
    const old = byId.get(id);
    if (!old || old.removed) continue;
    byId.delete(id);
    // The row stays, emptied, so that another device does not bring the trade back.
    writes.set(id, row(code, id, null));
  }
  if (added) {
    const count = await db("trades?select=id&limit=1", "GET", undefined, "count=exact");
    const all = Number(count.headers.get("content-range")?.split("/")[1] ?? 0);
    if (stored.length + added > MOST.perCode || all + added > MOST.all) throw new JournalFull();
  }
  if (writes.size) await db("trades?on_conflict=code,id", "POST", [...writes.values()], "resolution=merge-duplicates");
  return [...byId.values()]
    .filter((r) => !r.removed)
    .map((r) => ({ ...r.data, context: undefined }))
    .sort((a, b) => b.added - a.added);
}

/** Follows stored open trades, so results come in while nobody has the site open. */
export async function followTrades(): Promise<{ followed: number; errors: string[] }> {
  const errors: string[] = [];
  let followed = 0;
  const before = new Date(Date.now() - REST_MS).toISOString();
  const open = (await (
    await db(`trades?select=code,id,data,updated_at&done=is.false&updated_at=lt.${before}&order=updated_at&limit=${MOST.followed}`)
  ).json()) as { code: string; id: string; data: Trade; updated_at: string }[];
  for (const r of open) {
    const t = r.data;
    try {
      let next = t;
      try {
        next = await follow({ id: t.coinId, base: t.base, market: t.market ?? "futures", decimals: t.decimals }, t);
      } catch (e) {
        errors.push(e instanceof Error ? e.message : String(e));
      }
      const { done, data, updated_at } = row(r.code, r.id, next);
      // Only if nobody changed it meanwhile; a failed one also moves to the back of the queue.
      const same = `code=eq.${r.code}&id=eq.${r.id}&updated_at=eq.${encodeURIComponent(r.updated_at)}`;
      await db(`trades?${same}`, "PATCH", { done, data, updated_at });
      if (next !== t) followed++;
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  return { followed, errors };
}
