import { SUPABASE_URL } from "@/config/server";

/** Supabase answers with at most 1,000 rows at a time. */
export const PAGE = 1000;

/** Runs on the server only: it needs the secret key. */
export async function db(path: string, method = "GET", body?: unknown, prefer = ""): Promise<Response> {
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
