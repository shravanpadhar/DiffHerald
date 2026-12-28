import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bsky = vi.hoisted(() => ({ login: vi.fn(), post: vi.fn() }));
vi.mock("@atproto/api", () => ({
  AtpAgent: class { login = bsky.login; post = bsky.post; },
  RichText: class { text: string; facets: unknown[] = []; constructor(o: { text: string }) { this.text = o.text; } async detectFacets() {} },
}));

import { POST as login } from "@/app/api/auth/login/route";
import { GET as plan } from "@/app/api/cron/plan/route";
import { POST as cronPublish } from "@/app/api/cron/publish/route";
import { GET as desk } from "@/app/api/desk/route";
import { POST as decide } from "@/app/api/drafts/[id]/decision/route";
import { POST as publish } from "@/app/api/drafts/[id]/publish/route";
import { PATCH as edit } from "@/app/api/drafts/[id]/route";
import { PUT as putRepos } from "@/app/api/repos/route";
import { GET as readRun } from "@/app/api/runs/[id]/route";
import { POST as step } from "@/app/api/runs/[id]/step/route";
import { POST as startRun } from "@/app/api/runs/route";
import { PUT as putVoice } from "@/app/api/voice/route";
import type { Db } from "@/lib/db/client";
import { saveClaims } from "@/lib/db/queries";
import { drafts, evidence, publications, repos, runs } from "@/lib/db/schema";
import { withReceiptLink } from "@/lib/publish/bluesky";
import { freshDb, GOOD_TEXT, goodClaim, MESSAGE, ownerHeaders, params, request, SECRETS, stubEnv } from "./helpers";

let db: Db, owner: { cookie: string };
beforeEach(async () => {
  stubEnv({ BLUESKY_HANDLE: "me.bsky.social", BLUESKY_APP_PASSWORD: "test" });
  db = await freshDb(); owner = await ownerHeaders();
  bsky.login.mockReset().mockResolvedValue({}); bsky.post.mockReset().mockResolvedValue({ uri: "at://did/app.bsky.feed.post/abc" });
});

async function draft(over: Partial<typeof drafts.$inferInsert> = {}) {
  const [run] = await db.insert(runs).values({ repoFullName: "acme/app", source: "owner", state: "done", finishedAt: new Date() }).returning();
  const rows = await db.insert(evidence).values({ runId: run.id, ref: "E1", kind: "commit", externalId: "abc", url: "https://github.com/acme/app/commit/abc", text: MESSAGE, happenedAt: new Date() }).returning();
  const [d] = await db.insert(drafts).values({ runId: run.id, channel: "bluesky", text: GOOD_TEXT, ...over }).returning();
  await saveClaims(d.id, [goodClaim], rows);
  return { id: d.id, runId: run.id };
}
const send = (h: Record<string, string>, body: unknown, method = "POST") => request("/x", { method, body, headers: h });
const status = async (id: string) => (await db.select().from(drafts).where(eq(drafts.id, id)))[0].status;

describe("access", () => {
  it("returns 401 on every owner route when signed out", async () => {
    const { id } = await draft();
    const all = await Promise.all([
      desk(request("/x")), edit(send({}, {}, "PATCH"), params(id)), decide(send({}, {}), params(id)), publish(send({}, {}), params(id)),
      putVoice(send({}, {}, "PUT")), putRepos(send({}, {}, "PUT")), startRun(send({}, { repo: "a/b", owner: true })),
    ]);
    expect(all.map((r) => r.status)).toEqual(Array(7).fill(401));
  });
  it("refuses a change from another site", async () => {
    const { id } = await draft();
    expect((await decide(send({ ...owner, origin: "https://evil.test" }, { action: "approve", version: 1 }), params(id))).status).toBe(403);
  });
  it("hides owner runs from visitors", async () => {
    const { runId } = await draft();
    expect((await readRun(request("/x"), params(runId))).status).toBe(404);
    expect((await step(send({}, {}), params(runId))).status).toBe(404);
    expect((await readRun(request("/x", { headers: owner }), params(runId))).status).toBe(200);
  });
  it("checks the login and stops guessing after 5 tries", async () => {
    const good = await login(send({}, { secret: SECRETS.OWNER_SECRET }));
    expect(good.headers.get("set-cookie")).toMatch(/HttpOnly; Secure; SameSite=Lax/);
    const codes = [];
    for (let i = 0; i < 5; i++) codes.push((await login(send({}, { secret: "no" }))).status);
    expect(codes).toEqual([401, 401, 401, 401, 429]);
  });
  it("needs the cron secret", async () => {
    expect((await plan(request("/x"))).status).toBe(401);
    expect((await cronPublish(send({ authorization: "Bearer wrong" }, {}))).status).toBe(401);
  });
  it("limits demo runs to 3 per visitor", async () => {
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await startRun(send({}, { repo: "acme/app" }))).status);
    expect(codes).toEqual([201, 201, 201, 429]);
    expect((await startRun(request("/x", { body: { repo: "acme/app" }, ip: "203.0.113.9" }))).status).toBe(201);
  });
  it("gives every error the same shape", async () => expect(await (await startRun(send({}, { repo: "bad" }))).json()).toEqual({ error: { code: "BAD_REPO", message: "Use the form owner/name, for example vercel/next.js." } }));
});

describe("desk", () => {
  it("approves, and returns 409 for an old version", async () => {
    const { id } = await draft();
    const go = () => decide(send(owner, { action: "approve", version: 1 }), params(id));
    expect((await go()).status).toBe(200); expect((await go()).status).toBe(409);
  });
  it("blocks an edit that adds an unsupported number", async () => {
    const { id } = await draft({ status: "approved" });
    const r = await edit(send(owner, { text: `${GOOD_TEXT} 50% faster`, claims: [goodClaim], version: 1 }, "PATCH"), params(id));
    expect(await r.json()).toMatchObject({ status: "blocked", version: 2 });
    expect((await decide(send(owner, { action: "approve", version: 2 }), params(id))).status).toBe(409);
  });
  it("schedules Bluesky only, and only in the future", async () => {
    const at = (ms: number) => new Date(Date.now() + ms).toISOString();
    const a = await draft(), b = await draft({ channel: "x" });
    expect((await decide(send(owner, { action: "schedule", version: 1, scheduledFor: at(-1000) }), params(a.id))).status).toBe(400);
    expect((await decide(send(owner, { action: "schedule", version: 1, scheduledFor: at(9e5) }), params(b.id))).status).toBe(400);
    expect((await decide(send(owner, { action: "schedule", version: 1, scheduledFor: at(9e5) }), params(a.id))).status).toBe(200);
  });
  it("saves repos and voice", async () => {
    expect((await putRepos(send(owner, { repos: ["acme/app", "acme/two"] }, "PUT"))).status).toBe(200);
    await putRepos(send(owner, { repos: ["acme/two"] }, "PUT"));
    await putVoice(send(owner, { samples: ["Short and plain."] }, "PUT"));
    expect(await (await desk(request("/x", { headers: owner }))).json()).toMatchObject({ repos: ["acme/two"], voice: ["Short and plain."] });
  });
});

describe("publishing", () => {
  const go = (id: string, action = "bluesky") => publish(send(owner, { action, version: 1 }), params(id));
  it("creates one post for two parallel calls", async () => {
    const { id } = await draft({ status: "approved" });
    const codes = (await Promise.all([go(id), go(id)])).map((r) => r.status).sort();
    expect(codes).toEqual([200, 409]); expect(bsky.post).toHaveBeenCalledTimes(1); expect(await status(id)).toBe("published");
  });
  it("never publishes without approval", async () => { const { id } = await draft(); expect((await go(id)).status).toBe(409); expect(bsky.post).not.toHaveBeenCalled(); });
  it("can try again after a failed sign-in", async () => {
    const { id } = await draft({ status: "approved" });
    bsky.login.mockRejectedValueOnce(new Error("401"));
    expect((await go(id)).status).toBe(502); expect((await go(id)).status).toBe(200);
  });
  it("marks an unclear result unknown and does not retry", async () => {
    const { id } = await draft({ status: "scheduled", scheduledFor: new Date(Date.now() - 1000) });
    bsky.post.mockRejectedValue(new Error("network"));
    const cron = () => cronPublish(send({ authorization: `Bearer ${SECRETS.CRON_SECRET}` }, {}));
    expect(await (await cron()).json()).toEqual({ published: 0, problems: ["PUBLISH_UNKNOWN"] });
    expect(await (await cron()).json()).toEqual({ published: 0, problems: [] });
    expect(bsky.post).toHaveBeenCalledTimes(1);
    expect((await go(id, "resolve_not_posted")).status).toBe(200); expect(await status(id)).toBe("approved");
  });
  it("turns a 10-minute-old claim into unknown", async () => {
    const { id } = await draft({ status: "scheduled", scheduledFor: new Date(Date.now() - 1000) });
    await db.insert(publications).values({ draftId: id, status: "publishing", createdAt: new Date(Date.now() - 11 * 60_000) });
    await cronPublish(send({ authorization: `Bearer ${SECRETS.CRON_SECRET}` }, {}));
    expect((await db.select().from(publications))[0].status).toBe("unknown"); expect(bsky.post).not.toHaveBeenCalled();
  });
  it("records a post made by hand", async () => { const { id } = await draft({ channel: "x", status: "approved" }); await go(id, "mark_posted"); expect(await status(id)).toBe("published"); });
  it("adds a short receipt link in bytes", () => {
    const r = withReceiptLink("café", "https://github.com/a");
    expect(r.link).toMatchObject({ start: 7, end: 22 }); expect(withReceiptLink("a".repeat(295), "https://github.com/a").link).toBeNull();
  });
});

describe("planner", () => {
  it("deletes old demo runs and plans at most 3 repos", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    await db.insert(runs).values({ repoFullName: "old/demo", source: "demo", createdAt: new Date(Date.now() - 15 * 86_400_000) });
    await db.insert(repos).values(["a/a", "a/b", "a/c", "a/d"].map((fullName) => ({ fullName })));
    const r = await (await plan(request("/x", { headers: { authorization: `Bearer ${SECRETS.CRON_SECRET}` } }))).json();
    expect(r.results).toHaveLength(3);
    expect(await db.select().from(runs).where(eq(runs.source, "demo"))).toHaveLength(0);
  });
});
