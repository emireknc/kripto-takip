import { connection } from "next/server";
import { sharedEstimates } from "@/lib/serverRecord";

/** The shared record, the same for every visitor. */
export async function GET() {
  await connection();
  try {
    return Response.json(await sharedEstimates(), {
      headers: { "cache-control": "public, s-maxage=600, stale-while-revalidate=600" },
    });
  } catch (e) {
    console.error("Shared record:", e);
    return Response.json({ error: "unavailable" }, { status: 502, headers: { "cache-control": "no-store" } });
  }
}
