/**
 * Free AI models, tried in this order: when one has used up its free limit or fails, the next one answers.
 * All speak the same protocol, so another provider is one more line. A provider without a key is skipped.
 */
const MODELS = [
  { url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", model: "gemini-3.8-flash", key: "GEMINI_API_KEY" },
  { url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", model: "gemini-3.5-flash-lite", key: "GEMINI_API_KEY" },
  { url: "https://api.groq.com/openai/v1/chat/completions", model: "openai/gpt-oss-120b", key: "GROQ_API_KEY" },
] as const;

export const hasAi = () => MODELS.some((m) => process.env[m.key]);

/** The answer as parsed JSON. Throws when no model gave one that `read` accepts. */
export async function askJson<T>(system: string, user: string, read: (raw: unknown) => T): Promise<T> {
  const failures: string[] = [];
  for (const { url, model, key } of MODELS) {
    const secret = process.env[key];
    if (!secret) continue;
    try {
      const res = await fetch(url, {
        method: "POST",
        cache: "no-store",
        signal: AbortSignal.timeout(40_000),
        headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
        body: JSON.stringify({
          model,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const reply = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      return read(JSON.parse(reply.choices?.[0]?.message?.content ?? ""));
    } catch (e) {
      failures.push(`${model}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  throw new Error(failures.join("; ") || "no AI key");
}
