import { connection } from "next/server";
import { loadModel } from "@/lib/serverModel";
import { passedModel } from "@/lib/shadow";

/** The learned model for visitors: null until a part of it has passed its exam. */
export async function GET() {
  await connection();
  try {
    const model = await loadModel();
    return Response.json(model && passedModel(model), {
      headers: { "cache-control": "public, s-maxage=3600, stale-while-revalidate=3600" },
    });
  } catch (e) {
    console.error("Model:", e);
    return Response.json({ error: "unavailable" }, { status: 502, headers: { "cache-control": "no-store" } });
  }
}
