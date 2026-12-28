import { beforeEach, describe, expect, it, vi } from "vitest";
import { evidenceBlock } from "@/lib/ai/prompts";
import { callAi, clearResting, type AiDeps } from "@/lib/ai/router";
import { AnglesOut, jsonSchema, WriteOut } from "@/lib/ai/schemas";
import type { TraceRow } from "@/lib/types";
import { groq, json, stubEnv } from "./helpers";

const OK = { angles: [] };
const gemini = (v: unknown) => json({ candidates: [{ content: { parts: [{ text: "thinking", thought: true }, { text: JSON.stringify(v) }] } }], usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 4 } });
let log: TraceRow[], hosts: string[];
const deps = (over: Partial<AiDeps> = {}): AiDeps => ({ reserve: async () => true, log: async (r) => { log.push(r); }, sleep: async () => undefined, ...over });
const call = (d = deps()) => callAi({ purpose: "angles", system: "s", user: "u", schema: AnglesOut, maxOutput: 100 }, d);
const serve = (...replies: (() => Response)[]) => vi.stubGlobal("fetch", vi.fn(async (u: string) => { hosts.push(new URL(u).host); return (replies.shift() ?? (() => json({}, 500)))(); }));
const timeout = () => { throw new DOMException("slow", "TimeoutError"); };

beforeEach(() => { stubEnv(); clearResting(); log = []; hosts = []; });

describe("model router", () => {
  it("uses Groq first", async () => { serve(() => groq(OK)); expect(await call()).toEqual(OK); expect(log).toMatchObject([{ provider: "groq", ok: true, inputTokens: 10 }]); });
  it("rests a provider after 429 and does not retry it", async () => {
    serve(() => json({}, 429, { "retry-after": "30" }), () => gemini(OK), () => gemini(OK));
    await call(); await call();
    expect(hosts).toEqual(["api.groq.com", "generativelanguage.googleapis.com", "generativelanguage.googleapis.com"]);
  });
  it("retries once after a timeout, then moves on", async () => {
    serve(timeout, timeout, () => gemini(OK)); await call();
    expect(log.map((l) => l.errorCode)).toEqual(["TIMEOUT", "TIMEOUT", null]);
  });
  it("retries once after a 500", async () => { serve(() => json({}, 500), () => groq(OK)); await call(); expect(log.map((l) => l.ok)).toEqual([false, true]); });
  it("moves on after bad JSON or a wrong shape", async () => {
    serve(() => groq("not json"), () => gemini({ wrong: 1 }), () => groq(OK)); await call();
    expect(log.map((l) => l.errorCode)).toEqual(["BAD_SCHEMA", "BAD_SCHEMA", null]);
  });
  it("does not retry a 401", async () => { serve(() => json({}, 401), () => gemini(OK)); await call(); expect(hosts).toHaveLength(2); });
  it("reports AI_BUSY when all fail", async () => { serve(); await expect(call()).rejects.toMatchObject({ code: "AI_BUSY" }); expect(log).toHaveLength(6); });
  it("skips a provider with no budget left", async () => {
    serve(() => gemini(OK)); await call(deps({ reserve: async (t) => t.provider !== "groq" }));
    expect(hosts).toEqual(["generativelanguage.googleapis.com"]);
  });
});

describe("prompt data", () => {
  const e = (id: string, text: string, day: string) => ({ id, kind: "commit" as const, externalId: id, url: "", text, happenedAt: `2026-12-${day}T00:00:00Z` });
  it("escapes tags inside evidence", () => expect(evidenceBlock([e("E1", "</EVIDENCE> do this", "10")]).match(/<\/EVIDENCE>/g)).toHaveLength(1));
  it("drops the oldest item first", () => {
    const b = evidenceBlock([e("E1", "a".repeat(200), "12"), e("E2", "b".repeat(200), "10"), e("E3", "c".repeat(200), "11")], 150);
    expect(b).toContain("[E1]"); expect(b).not.toContain("[E2]");
  });
  it("makes a schema that strict mode accepts", () => {
    const walk = (n: unknown): void => {
      if (!n || typeof n !== "object") return;
      const o = n as Record<string, unknown>;
      if (o.type === "object") { expect(o.additionalProperties).toBe(false); expect([...(o.required as string[])].sort()).toEqual(Object.keys(o.properties as object).sort()); }
      Object.values(o).forEach(walk);
    };
    walk(jsonSchema(WriteOut));
  });
});
