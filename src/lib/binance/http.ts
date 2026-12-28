export class DataError extends Error {}

const MAX_PARALLEL = 6;
let active = 0;
const queue: (() => void)[] = [];
/** Shared pause after a rate-limit response, so all requests back off together. */
let pausedUntil = 0;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function slot<T>(run: () => Promise<T>): Promise<T> {
  if (active >= MAX_PARALLEL) await new Promise<void>((r) => queue.push(r));
  active++;
  try {
    return await run();
  } finally {
    active--;
    queue.shift()?.();
  }
}

export async function getJson<T>(url: string, attempts = 4): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const wait = pausedUntil - Date.now();
    if (wait > 0) await sleep(wait);
    let status = 0;
    try {
      const res = await slot(() => fetch(url, { signal: AbortSignal.timeout(20_000), cache: "no-store" }));
      if (res.ok) return (await res.json()) as T;
      status = res.status;
    } catch {
      // Network error or timeout: retried below.
    }
    if (status === 451 || status === 403) throw new DataError("Binance bu bölgeden erişime izin vermiyor.");
    if (status === 429 || status === 418) {
      // 418 means the address is already banned for ignoring limits.
      pausedUntil = Date.now() + (status === 418 ? 120_000 : 5_000 * 2 ** attempt);
    } else if (status >= 400 && status < 500) {
      throw new DataError(`Binance isteği reddetti (${status}).`);
    }
    if (attempt + 1 >= attempts)
      throw new DataError(status === 429 || status === 418 ? "Binance istek sınırına ulaşıldı." : "Binance'e ulaşılamadı, bu internet ağı engelliyor olabilir.");
    if (status !== 429 && status !== 418) await sleep(1000 * 2 ** attempt);
  }
}
