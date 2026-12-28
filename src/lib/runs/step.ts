import "server-only";
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { repairPosts, findAngles, writePosts } from "../ai/pipeline";
import type { AiDeps } from "../ai/router";
import { db } from "../db/client";
import { draftsOf, evidenceRows, getRun, previousPosts, saveClaims, toEvidence, voiceSamples, type RunRow } from "../db/queries";
import { drafts, evidence, llmCalls, runs } from "../db/schema";
import { AppError } from "../errors";
import { cleanEvidence } from "../evidence/filter";
import { collect } from "../evidence/github";
import { percentile } from "../hooks/model";
import { checkDuplicate } from "../posts/duplicates";
import { isFinal, type RunSource, type RunState } from "../types";
import { takeSlot } from "./limits";

export async function createRun(repo: string, source: RunSource): Promise<RunRow> {
  const [r] = await db().insert(runs).values({ repoFullName: repo, source, public: source === "demo" }).returning();
  return r;
}

export const aiDeps = (runId: string): AiDeps => ({
  reserve: (t) => takeSlot(`ai:${t.provider}:${t.model}`, t.dailyLimit),
  log: async (row) => { await db().insert(llmCalls).values({ runId, ...row }); },
});

type Patch = Partial<typeof runs.$inferInsert> & { state: RunState };

async function work(run: RunRow): Promise<Patch> {
  const deps = aiDeps(run.id);
  switch (run.state) {
    case "created": {
      const got = await collect(run.repoFullName);
      const { kept, skipped } = cleanEvidence(got.items);
      // With no story we still show what was found, so the visitor can judge.
      const rows = kept.length ? kept : skipped.slice(0, 12);
      if (rows.length) await db().insert(evidence).values(rows.map((e, i) => ({
        runId: run.id, ref: `E${i + 1}`, kind: e.kind, externalId: e.externalId, url: e.url, text: e.text, happenedAt: new Date(e.happenedAt),
      }))).onConflictDoNothing();
      return { state: kept.length ? "collected" : "no_story", skippedCount: skipped.length, repoFullName: got.fullName };
    }
    case "collected": {
      const angles = await findAngles((await evidenceRows(run.id)).map(toEvidence), deps);
      return { state: angles.length ? "angled" : "no_story", angles };
    }
    case "angled": {
      const rows = await evidenceRows(run.id);
      const voice = run.source === "demo" ? [] : await voiceSamples();
      const { posts, hooks } = await writePosts(rows.map(toEvidence), run.angles[0], voice, deps);
      if (!posts.length) throw new AppError("AI_BUSY", "The AI returned no posts.", 503);
      await db().delete(drafts).where(eq(drafts.runId, run.id)); // a crashed earlier try may have left rows
      for (const p of posts) {
        const [d] = await db().insert(drafts).values({ runId: run.id, channel: p.channel, text: p.text, problems: p.problems, hooks, status: "blocked" }).returning({ id: drafts.id });
        await saveClaims(d.id, p.claims, rows);
      }
      return { state: "drafted" };
    }
    case "drafted": {
      const rows = await evidenceRows(run.id);
      const used = rows.map(toEvidence).filter((e) => run.angles[0].evidenceIds.includes(e.id));
      const all = await draftsOf(run.id);
      const failed = all.filter((d) => d.problems.length);
      if (failed.length) {
        const fixed = await repairPosts(used, failed, deps).catch((e: unknown) => {
          if (e instanceof AppError && e.code === "AI_BUSY") return failed; // stays blocked; good drafts survive
          throw e;
        });
        for (const f of fixed) {
          const d = failed.find((x) => x.channel === f.channel)!;
          Object.assign(d, { text: f.text, claims: f.claims, problems: f.problems });
          await saveClaims(d.id, f.claims, rows);
        }
      }
      const before = await previousPosts(run.id);
      for (const d of all) {
        const problems = [...d.problems, ...checkDuplicate(d.text, before)];
        await db().update(drafts).set({ text: d.text, problems, status: problems.length ? "blocked" : "draft", hookPercentile: percentile(d.text.split("\n")[0]) }).where(eq(drafts.id, d.id));
      }
      return { state: "checked" };
    }
    case "checked":
      return { state: (await draftsOf(run.id)).some((d) => d.status === "draft") ? "done" : "blocked" };
    default:
      return { state: run.state };
  }
}

const LOCK_SECONDS = 280;

/** Runs one step. A second caller gets the current row back and does no work. */
export async function stepRun(id: string): Promise<{ run: RunRow; busy: boolean }> {
  const seen = await getRun(id);
  if (isFinal(seen.state)) return { run: seen, busy: false };
  const [mine] = await db().update(runs).set({ lockedUntil: sql`now() + make_interval(secs => ${LOCK_SECONDS})` })
    .where(and(eq(runs.id, id), eq(runs.state, seen.state), or(isNull(runs.lockedUntil), lt(runs.lockedUntil, sql`now()`)))).returning();
  if (!mine) return { run: await getRun(id), busy: true };

  let patch: Patch;
  try { patch = await work(mine); } catch (e) {
    if (!(e instanceof AppError)) console.error("step failed", mine.state, e instanceof Error ? e.name : typeof e);
    patch = { state: "failed", errorCode: e instanceof AppError ? e.code : "INTERNAL" };
  }
  const [run] = await db().update(runs).set({ ...patch, lockedUntil: null, ...(isFinal(patch.state) ? { finishedAt: new Date() } : {}) }).where(eq(runs.id, id)).returning();
  return { run, busy: false };
}

/** Whether the next step will call an AI provider. The planner spaces those calls out. */
export async function nextStepUsesAi(run: RunRow): Promise<boolean> {
  if (run.state === "collected" || run.state === "angled") return true;
  return run.state === "drafted" && (await draftsOf(run.id)).some((d) => d.problems.length > 0);
}

/** Steps a run to the end. Stops early, and safely, when the deadline is close. */
export async function finishRun(id: string, opts: { gapMs?: number; deadline?: number; pace?: { last: number }; sleep?: (ms: number) => Promise<void> } = {}): Promise<RunRow> {
  const { gapMs = 0, deadline = Infinity, pace = { last: 0 } } = opts;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let run = await getRun(id);
  while (!isFinal(run.state)) {
    const ai = await nextStepUsesAi(run);
    const wait = ai ? Math.max(0, pace.last + gapMs - Date.now()) : 0;
    if (Date.now() + wait > deadline) return run;
    if (wait) await sleep(wait);
    const r = await stepRun(id);
    if (ai) pace.last = Date.now();
    if (r.busy) return r.run;
    run = r.run;
  }
  return run;
}
