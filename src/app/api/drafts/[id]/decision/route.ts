import { and, eq, inArray, notExists, sql } from "drizzle-orm";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { getDraft } from "@/lib/db/queries";
import { drafts, publications } from "@/lib/db/schema";
import { AppError, readJson, route } from "@/lib/errors";
import type { DraftStatus } from "@/lib/types";

const Body = z.object({ action: z.enum(["approve", "reject", "schedule"]), version: z.number().int(), scheduledFor: z.iso.datetime().optional() });
const FROM: Record<"approve" | "reject" | "schedule", DraftStatus[]> = {
  approve: ["draft", "scheduled"], schedule: ["draft", "approved", "scheduled"], reject: ["draft", "blocked", "approved", "scheduled"],
};

export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  await requireOwner(req);
  const b = Body.safeParse(await readJson(req, 2000));
  if (!b.success) throw new AppError("BAD_REQUEST", "Send an action and the version you saw.");
  const { action, version } = b.data;
  const { draft } = await getDraft((await params).id);
  if (action !== "reject" && draft.problems.length) throw new AppError("BLOCKED", "This draft has problems, so it cannot be approved.", 409);
  let scheduledFor: Date | null = null;
  if (action === "schedule") {
    if (draft.channel !== "bluesky") throw new AppError("WRONG_CHANNEL", "Only Bluesky posts can be scheduled. Post to X and LinkedIn by hand.");
    scheduledFor = new Date(b.data.scheduledFor ?? "");
    if (!(scheduledFor.getTime() > Date.now())) throw new AppError("BAD_TIME", "Pick a time in the future.");
  }
  const status = ({ approve: "approved", reject: "rejected", schedule: "scheduled" } as const)[action];
  const [row] = await db().update(drafts).set({ status, scheduledFor, version: sql`${drafts.version} + 1` })
    .where(and(eq(drafts.id, draft.id), eq(drafts.version, version), inArray(drafts.status, FROM[action]),
      notExists(db().select({ id: publications.id }).from(publications).where(eq(publications.draftId, draft.id))))).returning();
  if (!row) throw new AppError("STALE_VERSION", "This draft changed. Reload it first.", 409);
  return Response.json({ status: row.status, version: row.version, scheduledFor: row.scheduledFor });
});
