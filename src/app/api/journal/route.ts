import { parseTrade, UUID, type Trade } from "@/lib/journal";
import { JournalFull, syncTrades } from "@/lib/serverJournal";

const no = (status: number, error: string) => Response.json({ error }, { status });

/** Keeps one person's journal the same in the extension and on the site. The random code is the only key to it. */
export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > 2_000_000) return no(413, "too large");
  let body: { code?: unknown; trades?: unknown; removed?: unknown } | null;
  try {
    body = JSON.parse(text);
  } catch {
    return no(400, "invalid");
  }
  const { code, trades, removed } = body ?? {};
  const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
  if (!isId(code) || !Array.isArray(trades) || !Array.isArray(removed)) return no(400, "invalid");
  if (trades.length > 500 || removed.length > 500 || !removed.every(isId)) return no(400, "invalid");
  const parsed = trades.map(parseTrade);
  if (parsed.includes(null)) return no(400, "invalid");
  try {
    return Response.json(await syncTrades(code.toLowerCase(), parsed as Trade[], removed), {
      headers: { "cache-control": "no-store" },
    });
  } catch (e) {
    if (e instanceof JournalFull) return no(507, "full");
    console.error("Journal:", e);
    return no(502, "unavailable");
  }
}
