import { db } from "@/lib/supabase";

const HEADERS = { "access-control-allow-origin": "https://www.coinglass.com" };
/** The address is open, so what it can store is limited. */
const MOST = 300;

/** Keeps what someone typed at the end of the extension's guide. No name or code goes with it. */
export async function POST(request: Request) {
  const text = (await request.text()).trim();
  if (!text || text.length > 500) return Response.json({ error: "invalid" }, { status: 400, headers: HEADERS });
  try {
    const count = await db("wishes?select=id&limit=1", "GET", undefined, "count=exact");
    if (Number(count.headers.get("content-range")?.split("/")[1] ?? 0) >= MOST) throw new Error("full");
    await db("wishes", "POST", { text });
    return Response.json({ ok: true }, { headers: HEADERS });
  } catch (e) {
    console.error("Wish:", e);
    return Response.json({ error: "unavailable" }, { status: 502, headers: HEADERS });
  }
}
