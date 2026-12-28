import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { vi } from "vitest";
import { sessionCookie } from "@/lib/auth/session";
import { setDb, type Db } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";

/** An in-memory Postgres with the real migration applied. */
export async function freshDb(): Promise<Db> {
  const d = drizzle(new PGlite(), { schema });
  await migrate(d, { migrationsFolder: "./drizzle" });
  setDb(d as unknown as Db);
  return d as unknown as Db;
}

export const SECRETS = { OWNER_SECRET: "o".repeat(40), SESSION_SECRET: "s".repeat(40), CRON_SECRET: "c".repeat(40), MCP_TOKEN: "m".repeat(40), IP_HASH_SALT: "i".repeat(40) };
export function stubEnv(extra: Record<string, string> = {}) {
  for (const [k, v] of Object.entries({ ...SECRETS, GROQ_API_KEY: "test", GEMINI_API_KEY: "test", OPENROUTER_API_KEY: "test", ...extra })) vi.stubEnv(k, v);
}

export const SITE = "https://site.test";
export function request(path: string, opts: { method?: string; body?: unknown; headers?: Record<string, string>; ip?: string } = {}) {
  return new Request(SITE + path, {
    method: opts.method ?? (opts.body === undefined ? "GET" : "POST"),
    headers: { host: "site.test", origin: SITE, "content-type": "application/json", "x-forwarded-for": opts.ip ?? "203.0.113.1", ...opts.headers },
    ...(opts.body === undefined ? {} : { body: JSON.stringify(opts.body) }),
  });
}
export const ownerHeaders = async () => ({ cookie: (await sessionCookie()).split(";")[0] });
export const params = (id: string) => ({ params: Promise.resolve({ id }) });
export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });
export const groq = (content: unknown) => json({ choices: [{ message: { content: typeof content === "string" ? content : JSON.stringify(content) } }], usage: { prompt_tokens: 10, completion_tokens: 5 } });

const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
export const commit = (sha: string, message: string, over: Record<string, unknown> = {}) => ({
  sha, html_url: `https://github.com/acme/app/commit/${sha}`, author: { login: "ann", type: "User" }, parents: [{}], commit: { message, author: { name: "Ann", date: day(2) } }, ...over,
});
export type GithubFake = { commits?: unknown[]; releases?: unknown[]; pulls?: unknown[]; status?: number; headers?: Record<string, string>; emptyRepo?: boolean };
export function github(url: string, g: GithubFake): Response {
  if (g.status) return json({ message: "no" }, g.status, g.headers);
  const path = new URL(url).pathname;
  if (path.endsWith("/commits")) return g.emptyRepo ? json({ message: "Git Repository is empty." }, 409) : json(g.commits ?? []);
  if (path.endsWith("/releases")) return json(g.releases ?? []);
  if (path.endsWith("/pulls")) return json(g.pulls ?? []);
  return json({ full_name: "acme/app", private: false, default_branch: "main" });
}

export const MESSAGE = "perf(ci): cache pnpm store, CI drops from 14 min to 3 min";
export const GOOD_TEXT = "CI drops from 14 min to 3 min after one cache key.";
export const goodClaim = { span: "CI drops from 14 min to 3 min", evidenceId: "E1", quote: "CI drops from 14 min to 3 min" };
export const goodPosts = (["x", "bluesky", "linkedin"] as const).map((channel) => ({ channel, text: GOOD_TEXT, claims: [goodClaim] }));
