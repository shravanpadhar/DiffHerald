import { optionalEnv, type EnvName } from "../env";

export type ProviderId = "groq" | "gemini" | "openrouter";
export type Purpose = "angles" | "write" | "repair" | "baseline";
export type Target = { provider: ProviderId; model: string; dailyLimit: number };

// Every model ID lives here. Daily limits sit a little under the published ones.
const GROQ_SMALL: Target = { provider: "groq", model: "openai/gpt-oss-20b", dailyLimit: 95 };
const GROQ_LARGE: Target = { provider: "groq", model: "openai/gpt-oss-120b", dailyLimit: 95 };
const GEMINI: Target = { provider: "gemini", model: "gemini-3.5-flash", dailyLimit: 200 };
const OPENROUTER: Target = { provider: "openrouter", model: "z-ai/glm-5.3:free", dailyLimit: 45 };

export const targetsFor = (purpose: Purpose): Target[] => [purpose === "angles" ? GROQ_SMALL : GROQ_LARGE, GEMINI, OPENROUTER];

const KEY: Record<ProviderId, EnvName> = { groq: "GROQ_API_KEY", gemini: "GEMINI_API_KEY", openrouter: "OPENROUTER_API_KEY" };
export const providerKey = (p: ProviderId) => optionalEnv(KEY[p]);

export type Prompt = { system: string; user: string; schema: Record<string, unknown>; maxOutput: number };

export function buildRequest(t: Target, key: string, p: Prompt): { url: string; init: RequestInit } {
  if (t.provider === "gemini") return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${t.model}:generateContent`,
    init: {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: p.system }] },
        contents: [{ role: "user", parts: [{ text: p.user }] }],
        generationConfig: { responseMimeType: "application/json", responseJsonSchema: p.schema, maxOutputTokens: p.maxOutput, thinkingConfig: { thinkingLevel: "low" } },
      }),
    },
  };
  const groq = t.provider === "groq";
  return {
    url: groq ? "https://api.groq.com/openai/v1/chat/completions" : "https://openrouter.ai/api/v1/chat/completions",
    init: {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: t.model,
        messages: [{ role: "system", content: p.system }, { role: "user", content: p.user }],
        response_format: { type: "json_schema", json_schema: { name: "result", strict: true, schema: p.schema } },
        ...(groq ? { max_completion_tokens: p.maxOutput, reasoning_effort: "low" } : { max_tokens: p.maxOutput }),
      }),
    },
  };
}

type Parsed = { text: string; input: number | null; output: number | null };
export function readResponse(provider: ProviderId, body: unknown): Parsed {
  if (provider === "gemini") {
    const b = body as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[]; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number } };
    const parts = b.candidates?.[0]?.content?.parts ?? [];
    return { text: parts.filter((x) => !x.thought).map((x) => x.text ?? "").join(""), input: b.usageMetadata?.promptTokenCount ?? null, output: b.usageMetadata?.candidatesTokenCount ?? null };
  }
  const b = body as { choices?: { message?: { content?: string | null } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  return { text: b.choices?.[0]?.message?.content ?? "", input: b.usage?.prompt_tokens ?? null, output: b.usage?.completion_tokens ?? null };
}
