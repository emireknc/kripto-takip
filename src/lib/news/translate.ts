/** MyMemory: free and keyless, with a daily character limit per visitor address. */
const API = "https://api.mymemory.translated.net/get";

export class QuotaError extends Error {}

interface Reply {
  responseData?: { translatedText?: string };
  responseStatus: number | string;
  quotaFinished?: boolean | null;
}

export function readReply(httpStatus: number, body: Reply | null): string {
  if (httpStatus === 429 || body?.quotaFinished || +(body?.responseStatus ?? 0) === 429) throw new QuotaError("quota");
  const text = body?.responseData?.translatedText;
  if (httpStatus !== 200 || +(body?.responseStatus ?? 0) !== 200 || !text) throw new Error("translation failed");
  // The service can answer "OK" with its limit warning in place of the text.
  if (text.startsWith("MYMEMORY WARNING")) throw new QuotaError("quota");
  return text;
}

export async function toTurkish(text: string): Promise<string> {
  const q = new URLSearchParams({ q: text, langpair: "en|tr" });
  const res = await fetch(`${API}?${q}`, { signal: AbortSignal.timeout(15_000) });
  return readReply(res.status, await res.json().catch(() => null));
}

/** Fallback link when the free limit is used up. */
export const googleTranslateUrl = (text: string) =>
  `https://translate.google.com/?${new URLSearchParams({ sl: "en", tl: "tr", op: "translate", text })}`;
