import { LEARN } from "@/config/analysis";
import { SERVER_RECORD, SHADOW_SHOWN } from "@/config/server";
import { loadClosedKlines, loadFlowCandles, loadKlines, serverNow } from "./binance/api";
import { learn, type Learned } from "./learn";
import { estimateId, estimates, fresh, held, settle, type Estimate } from "./scorecard";
import { followTrades } from "./serverJournal";
import { loadModel } from "./serverModel";
import { FLOW_CANDLES, liveResults, shadowEstimates, withModel, type FlowCandle, type ShadowModel, type ShadowStatus } from "./shadow";
import { db, PAGE } from "./supabase";
import { touchChance } from "./touch";
import type { Coin } from "./types";

const read = async (query: string): Promise<Estimate[]> =>
  ((await (await db(`estimates?select=data&${query}`)).json()) as { data: Estimate }[]).map((r) => r.data);

/** Estimates of the model in training share the table with the site's own. */
const OWN = "data->>model=is.null";
const IN_TRAINING = "data->>model=not.is.null";

const readPages = async (query: string, count: number) =>
  (
    await Promise.all(
      Array.from({ length: count / PAGE }, (_, i) => read(`${query}&limit=${PAGE}&offset=${i * PAGE}`)),
    )
  ).flat();

export async function sharedEstimates(): Promise<Estimate[]> {
  return readPages(`${OWN}&order=due.desc,id`, SERVER_RECORD.shown);
}

/** The latest exam of the model in training and how its live estimates turned out. */
export async function shadowStatus(): Promise<ShadowStatus | null> {
  const model = await loadModel();
  if (!model) return null;
  const [done, open] = await Promise.all([
    readPages(`${IN_TRAINING}&done=is.true&order=due.desc,id`, SHADOW_SHOWN),
    read(`${IN_TRAINING}&done=is.false&limit=${PAGE}`),
  ]);
  const list = done.filter((e) => e.model === model.version);
  return {
    version: model.version,
    trainedTo: model.trainedTo,
    exam: model.exam,
    waiting: open.length,
    live: liveResults(list),
    misses: list.filter((e) => !held(e)).slice(0, 3),
  };
}

/** Checks the model's finished estimates of one coin and stores new ones next to the site's own. */
async function runShadow(coin: Coin, candles: FlowCandle[], open: Estimate[], model: ShadowModel | null, own: Learned) {
  const done = open.flatMap((e) => (e.coinId === coin.id && e.due <= own.asOf ? (settle(e, candles) ?? []) : []));
  const made = model ? shadowEstimates(model, coin, candles, own) : [];
  const row = (e: Estimate) => ({ id: estimateId(e), due: e.due, done: !!e.result, data: e });
  if (done.length) await db("estimates", "POST", done.map(row), "resolution=merge-duplicates");
  if (made.length) await db("estimates", "POST", made.map(row), "resolution=ignore-duplicates");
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

/** The journal is separate: a problem there does not undo the record. */
const follow = () => followTrades().catch((e) => ({ followed: 0, errors: [String(e)] }));

/** Follows the journal's open trades on every call; checks and writes estimates at most once per four-hour slot. */
export async function runRecord() {
  const slot = Math.floor(Date.now() / SERVER_RECORD.everyMs);
  // Changing the row and looking at it is one step, so two calls cannot both win.
  const claimed = await (await db(`runs?id=eq.1&slot=lt.${slot}`, "PATCH", { slot }, "return=representation")).json();
  if (!claimed.length) return { skipped: true, ...(await follow()) };

  const { tf, coins } = SERVER_RECORD;
  let settled = 0;
  let written = 0;
  const errors: string[] = [];
  let failed = 0;
  try {
    const open = await read(`${OWN}&done=is.false&limit=${PAGE}`);
    // The model in training must never stop the site's own record.
    const quiet = (e: unknown) => {
      errors.push(`Shadow: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    };
    const model = await loadModel().catch(quiet);
    const inTraining = (await read(`${IN_TRAINING}&done=is.false&order=due&limit=${PAGE}`).catch(quiet)) ?? [];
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
      const flow = (await loadFlowCandles(coin, FLOW_CANDLES).catch(quiet)) ?? [];
      await runShadow(coin, flow, inTraining, model, learned).catch(quiet);
      const shown = model ? withModel(learned, model, coin.id, flow) : learned;
      const list = fresh(open, estimates(coin, tf, shown, touchChance)).filter((e) => e.due > serverNow());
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
  const trades = await follow();
  return { settled, written, followed: trades.followed, errors: [...errors, ...trades.errors] };
}
