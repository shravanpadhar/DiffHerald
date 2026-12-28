import { AppError, route } from "@/lib/errors";
import { isOwner, requireSameOrigin } from "@/lib/auth/session";
import { getRun } from "@/lib/db/queries";
import { stepRun } from "@/lib/runs/step";

export const maxDuration = 270; // shorter than the 280 s lock in step.ts

export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const run = await getRun((await params).id);
  if (run.source !== "demo") {
    if (!(await isOwner(req))) throw new AppError("NOT_FOUND", "Run not found.", 404);
    requireSameOrigin(req);
  }
  const r = await stepRun(run.id);
  return Response.json({ state: r.run.state, busy: r.busy, errorCode: r.run.errorCode });
});
