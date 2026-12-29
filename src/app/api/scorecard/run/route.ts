import { runRecord } from "@/lib/serverRecord";

export const maxDuration = 300;

/** Called every hour by the database. Open to anyone, but estimates are made only once per four hours. */
export async function POST() {
  try {
    const result = await runRecord();
    if ("errors" in result && result.errors?.length) console.error("Record run:", result.errors);
    return Response.json("errors" in result ? { ...result, errors: result.errors?.length } : result);
  } catch (e) {
    console.error("Record run:", e);
    return Response.json({ error: "failed" }, { status: 502 });
  }
}
