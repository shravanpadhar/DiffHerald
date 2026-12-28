import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { getDraft } from "@/lib/db/queries";
import { drafts, publications } from "@/lib/db/schema";
import { AppError, readJson, route } from "@/lib/errors";
import { publishBluesky } from "@/lib/publish/bluesky";

export const maxDuration = 60;
const Body = z.object({ action: z.enum(["bluesky", "mark_posted", "resolve_posted", "resolve_not_posted"]), version: z.number().int() });

export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  await requireOwner(req);
  const b = Body.safeParse(await readJson(req, 2000));
  if (!b.success) throw new AppError("BAD_REQUEST", "Send an action and the version you saw.");
  const { draft } = await getDraft((await params).id);
  if (draft.version !== b.data.version) throw new AppError("STALE_VERSION", "This draft changed. Reload it first.", 409);

  if (b.data.action === "bluesky") return Response.json({ url: await publishBluesky(draft.id, b.data.version) });

  if (b.data.action === "mark_posted") {
    if (draft.channel === "bluesky") throw new AppError("WRONG_CHANNEL", "Publish Bluesky posts with the button.");
    if (draft.status !== "approved") throw new AppError("NOT_APPROVED", "Approve this draft first.", 409);
    await db().insert(publications).values({ draftId: draft.id, status: "published" }).onConflictDoNothing();
    await db().update(drafts).set({ status: "published" }).where(eq(drafts.id, draft.id));
    return Response.json({ ok: true });
  }

  // The owner looked at the profile and tells us what really happened.
  const unknown = and(eq(publications.draftId, draft.id), eq(publications.status, "unknown"));
  if (b.data.action === "resolve_posted") {
    const [r] = await db().update(publications).set({ status: "published" }).where(unknown).returning();
    if (!r) throw new AppError("NOTHING_TO_RESOLVE", "This post is not waiting for a check.", 409);
    await db().update(drafts).set({ status: "published" }).where(eq(drafts.id, draft.id));
  } else {
    // Back to approved before the claim goes, so the schedule cannot pick it up again by itself.
    await db().update(drafts).set({ status: "approved", scheduledFor: null }).where(and(eq(drafts.id, draft.id), eq(drafts.status, "scheduled")));
    const [r] = await db().delete(publications).where(unknown).returning();
    if (!r) throw new AppError("NOTHING_TO_RESOLVE", "This post is not waiting for a check.", 409);
  }
  return Response.json({ ok: true });
});
