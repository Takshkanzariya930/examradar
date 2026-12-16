import "server-only";

const BASE = "https://api.prod.adaptionlabs.ai/api/v1";
/** Fastest first; the next one is tried if a call fails. */
export const MODELS = ["glm-5.3-flash", "qwen3.8-27b"];

type Msg = { role: "system" | "user" | "assistant"; content: string };

interface ChatOpts {
  messages: Msg[];
  schema?: { name: string; schema: object };
  maxTokens?: number;
  temperature?: number;
  /** Per-model time limit, so a slow model fails over to the next one before the route times out. */
  timeoutMs?: number;
}

export async function chat({ messages, schema, maxTokens = 8000, temperature = 0.4, timeoutMs = 40_000 }: ChatOpts): Promise<string> {
  const key = process.env.ADAPTION_API_KEY;
  if (!key) throw new Error("ADAPTION_API_KEY is not set");
  let lastErr: unknown;
  for (const model of MODELS) {
    try {
      const res = await fetch(`${BASE}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: maxTokens,
          temperature,
          reasoning_effort: "low",
          ...(schema && { response_format: { type: "json_schema", json_schema: { ...schema, strict: true } } }),
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`${model}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      const data = await res.json();
      const content: string | null = data.choices?.[0]?.message?.content;
      if (!content) throw new Error(`${model}: empty response`);
      if (schema) JSON.parse(content); // validate before returning
      return content;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}
