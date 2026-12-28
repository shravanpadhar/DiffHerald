import type { z } from "zod";
import { AppError } from "../errors";
import type { TraceRow } from "../types";
import { buildRequest, providerKey, readResponse, targetsFor, type ProviderId, type Purpose, type Target } from "./providers";
import { jsonSchema } from "./schemas";

export type AiDeps = {
  /** Reserves one call in the daily budget. false means the budget is used up. */
  reserve: (t: Target) => Promise<boolean>;
  log: (row: TraceRow) => Promise<void>;
  sleep?: (ms: number) => Promise<void>;
  only?: ProviderId;
};
type Call<T> = { purpose: Purpose; system: string; user: string; schema: z.ZodType<T>; maxOutput: number };

const TIMEOUT = 25_000;
const resting = new Map<string, number>(); // per server instance
export const clearResting = () => resting.clear();

function restSeconds(res: Response): number {
  const h = res.headers.get("retry-after");
  if (!h) return 60;
  const n = Number(h);
  if (Number.isFinite(n)) return Math.max(1, n);
  const until = (Date.parse(h) - Date.now()) / 1000;
  return Number.isFinite(until) ? Math.max(1, until) : 60;
}

export async function callAi<T>(call: Call<T>, deps: AiDeps): Promise<T> {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const schema = jsonSchema(call.schema);

  for (const t of targetsFor(call.purpose)) {
    if (deps.only && t.provider !== deps.only) continue;
    const key = providerKey(t.provider), name = `${t.provider}:${t.model}`;
    if (!key || (resting.get(name) ?? 0) > Date.now()) continue;

    for (let attempt = 0; attempt < 2; attempt++) {
      if (!(await deps.reserve(t))) break;
      const started = Date.now();
      const log = (ok: boolean, errorCode: string | null, input: number | null = null, output: number | null = null) =>
        deps.log({ purpose: call.purpose, provider: t.provider, model: t.model, inputTokens: input, outputTokens: output, latencyMs: Date.now() - started, ok, errorCode });

      let res: Response, body: unknown;
      try {
        const { url, init } = buildRequest(t, key, { system: call.system, user: call.user, schema, maxOutput: call.maxOutput });
        res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT) });
        body = res.ok ? await res.json() : null;
      } catch (e) {
        const timeout = e instanceof Error && e.name === "TimeoutError";
        await log(false, timeout ? "TIMEOUT" : "NETWORK");
        if (attempt === 0) { await sleep(1000); continue; }
        break;
      }
      if (res.status === 429) {
        resting.set(name, Date.now() + restSeconds(res) * 1000);
        await log(false, "HTTP_429");
        break;
      }
      if (!res.ok) {
        await log(false, `HTTP_${res.status}`);
        if (res.status >= 500 && attempt === 0) { await sleep(1000); continue; }
        break;
      }
      const out = readResponse(t.provider, body);
      let parsed: z.ZodSafeParseResult<T> | null = null;
      try { parsed = call.schema.safeParse(JSON.parse(out.text)); } catch { /* not JSON */ }
      if (parsed?.success) {
        await log(true, null, out.input, out.output);
        return parsed.data;
      }
      await log(false, "BAD_SCHEMA", out.input, out.output);
      break;
    }
  }
  throw new AppError("AI_BUSY", "The free AI services are busy. Open a saved example, or try again later.", 503);
}
