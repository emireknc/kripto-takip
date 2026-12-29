import { connection } from "next/server";
import { shadowStatus } from "@/lib/serverRecord";

/** How the model in training is doing, the same for every visitor. */
export async function GET() {
  await connection();
  try {
    return Response.json(await shadowStatus(), {
      headers: { "cache-control": "public, s-maxage=1800, stale-while-revalidate=1800" },
    });
  } catch (e) {
    console.error("Shadow status:", e);
    return Response.json({ error: "unavailable" }, { status: 502, headers: { "cache-control": "no-store" } });
  }
}
