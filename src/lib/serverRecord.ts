import { LEARN } from "@/config/analysis";
import { SERVER_RECORD, SUPABASE_URL } from "@/config/server";
import { loadClosedKlines, loadKlines, serverNow } from "./binance/api";
import { learn } from "./learn";
import { estimateId, estimates, fresh, settle, type Estimate } from "./scorecard";
import { touchChance } from "./touch";

/** Runs on the server only: it needs the secret key. */
async function db(path: string, method = "GET", body?: unknown, prefer = ""): Promise<Response> {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is missing");
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
    headers: { apikey: key, "content-type": "application/json", ...(prefer && { prefer }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res;
}

const read = async (query: string): Promise<Estimate[]> =>
  ((await (await db(`estimates?select=data&${query}`)).json()) as { data: Estimate }[]).map((r) => r.data);

/** Supabase answers with at most 1,000 rows at a time. */
const PAGE = 1000;

export async function sharedEstimates(): Promise<Estimate[]> {
  const pages = Array.from({ length: SERVER_RECORD.shown / PAGE }, (_, i) => i * PAGE);
  return (await Promise.all(pages.map((offset) => read(`order=due.desc,id&limit=${PAGE}&offset=${offset}`)))).flat();
}

/** Tries every item, so that one failing coin does not stop the others. */
async function each<T>(items: readonly T[], work: (item: T) => Promise<void>): Promise<string[]> {
  const errors: string[] = [];
  for (const item of items) {
    try {
      await work(item);
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  return errors;
}

/** Checks finished estimates and writes new ones, at most once per four-hour slot. */
export async function runRecord() {
  const slot = Math.floor(Date.now() / SERVER_RECORD.everyMs);
  // Changing the row and looking at it is one step, so two calls cannot both win.
  const claimed = await (await db(`runs?id=eq.1&slot=lt.${slot}`, "PATCH", { slot }, "return=representation")).json();
  if (!claimed.length) return { skipped: true };

  const { tf, coins } = SERVER_RECORD;
  let settled = 0;
  let written = 0;
  const errors: string[] = [];
  let failed = 0;
  try {
    const open = await read(`done=is.false&limit=${PAGE}`);
    errors.push(
      ...(await each(
        open.filter((e) => e.due + 5_000 < Date.now()),
        async (e) => {
          const coin = coins.find((c) => c.id === e.coinId);
          const done = coin && settle(e, await loadKlines(coin, e.tf, e.candles, e.due - 1));
          if (!done) return;
          await db(`estimates?id=eq.${encodeURIComponent(estimateId(e))}&done=is.false`, "PATCH", { done: true, data: done });
          settled++;
        },
      )),
    );
    const problems = await each(coins, async (coin) => {
      const learned = learn(await loadClosedKlines(coin, tf, LEARN.candles));
      if (!learned) return;
      const list = fresh(open, estimates(coin, tf, learned, touchChance)).filter((e) => e.due > serverNow());
      if (!list.length) return;
      const rows = list.map((e) => ({ id: estimateId(e), due: e.due, data: e }));
      await db("estimates", "POST", rows, "resolution=ignore-duplicates");
      written += rows.length;
    });
    failed = problems.length;
    errors.push(...problems);
  } catch (e) {
    failed = coins.length;
    errors.push(e instanceof Error ? e.message : String(e));
  }
  // Nothing worked: let the next hourly call try again.
  if (failed === coins.length) await db("runs?id=eq.1", "PATCH", { slot: slot - 1 });
  return { settled, written, errors };
}
