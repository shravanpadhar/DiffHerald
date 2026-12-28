import { and, asc, eq, gt, inArray, lt, notInArray, sql } from "drizzle-orm";
import { requireBearer } from "@/lib/auth/bearer";
import { db } from "@/lib/db/client";
import { counters, repos, runs } from "@/lib/db/schema";
import { route } from "@/lib/errors";
import { reserveRun } from "@/lib/runs/limits";
import { createRun, finishRun } from "@/lib/runs/step";
import { isFinal } from "@/lib/types";

export const maxDuration = 300;
const FINAL = ["done", "no_story", "blocked", "failed"] as const;
const days = (n: number) => new Date(Date.now() - n * 86_400_000);

/** Creates drafts for review. It never approves or publishes. */
export const GET = route(async (req: Request) => {
  requireBearer(req, "CRON_SECRET");
  // Leaves room for one slow step before Vercel stops the function.
  const deadline = Date.now() + 200_000, pace = { last: 0 };
  await db().delete(runs).where(and(eq(runs.source, "demo"), lt(runs.createdAt, days(14))));
  await db().delete(counters).where(lt(counters.windowStart, days(2)));

  const results: { repo: string; state: string }[] = [];
  const finish = async (id: string, repo: string) => {
    const r = await finishRun(id, { gapMs: 35_000, deadline, pace });
    results.push({ repo, state: r.state });
    return isFinal(r.state);
  };

  // First finish what yesterday's time limit left open.
  const open = await db().select().from(runs).where(and(eq(runs.source, "cron"), notInArray(runs.state, [...FINAL]), gt(runs.createdAt, days(3)))).orderBy(asc(runs.createdAt)).limit(3);
  for (const r of open) if (!(await finish(r.id, r.repoFullName))) return Response.json({ results, more: true });

  const due = await db().select().from(repos).where(eq(repos.enabled, true)).orderBy(sql`${repos.lastPlannedAt} asc nulls first`).limit(3 - open.length);
  for (const repo of due) {
    await reserveRun("cron");
    const run = await createRun(repo.fullName, "cron");
    await db().update(repos).set({ lastPlannedAt: new Date() }).where(inArray(repos.id, [repo.id]));
    if (!(await finish(run.id, repo.fullName))) return Response.json({ results, more: true });
  }
  return Response.json({ results, more: false });
});
