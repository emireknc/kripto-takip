import { SHADOW_MODEL_URL } from "@/config/server";
import { usableModel, type ShadowModel } from "./shadow";

/** The model of last night, or null when it is missing or too old. */
export async function loadModel(): Promise<ShadowModel | null> {
  const res = await fetch(SHADOW_MODEL_URL, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Shadow model ${res.status}`);
  const raw: unknown = await res.json();
  return usableModel(raw, Date.now()) ? raw : null;
}
