import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/session";
import { checkPost } from "@/lib/ai/pipeline";
import { db } from "@/lib/db/client";
import { getDraft, previousPosts, saveClaims, toEvidence } from "@/lib/db/queries";
import { drafts } from "@/lib/db/schema";
import { AppError, readJson, route } from "@/lib/errors";
import { percentile } from "@/lib/hooks/model";
import { checkDuplicate } from "@/lib/posts/duplicates";

const Body = z.object({
  text: z.string().max(5000), version: z.number().int(),
  claims: z.array(z.object({ span: z.string().max(2000), evidenceId: z.string().max(10), quote: z.string().max(400) })).max(20),
});

export const PATCH = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  await requireOwner(req);
  const b = Body.safeParse(await readJson(req));
  if (!b.success) throw new AppError("BAD_REQUEST", "Send text, claims and version.");
  const { draft, run, evidence } = await getDraft((await params).id);
  const text = b.data.text.trim();
  const problems = [...checkPost(text, draft.channel, b.data.claims, evidence.map(toEvidence)), ...checkDuplicate(text, await previousPosts(run.id))];
  const status = problems.length ? "blocked" as const : "draft" as const; // an edit always needs a new approval
  const [row] = await db().update(drafts).set({ text, problems, status, scheduledFor: null, hookPercentile: percentile(text.split("\n")[0]), version: sql`${drafts.version} + 1` })
    .where(and(eq(drafts.id, draft.id), eq(drafts.version, b.data.version), inArray(drafts.status, ["draft", "blocked", "approved", "scheduled", "rejected"]))).returning();
  if (!row) throw new AppError("STALE_VERSION", "This draft changed or is already published. Reload it first.", 409);
  await saveClaims(draft.id, b.data.claims, evidence);
  return Response.json({ status, problems, version: row.version });
});
