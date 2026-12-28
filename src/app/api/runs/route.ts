import { route, AppError, readJson } from "@/lib/errors";
import { isOwner, requireSameOrigin } from "@/lib/auth/session";
import { parseRepo } from "@/lib/evidence/github";
import { reserveRun, visitorKey } from "@/lib/runs/limits";
import { createRun } from "@/lib/runs/step";

export const POST = route(async (req: Request) => {
  const body = (await readJson(req, 2000)) as { repo?: unknown; owner?: unknown } | null;
  const repo = parseRepo(body?.repo);
  const owner = body?.owner === true;
  if (owner) {
    if (!(await isOwner(req))) throw new AppError("UNAUTHORIZED", "Sign in first.", 401);
    requireSameOrigin(req);
  }
  await reserveRun(owner ? "owner" : "demo", owner ? undefined : visitorKey(req));
  const run = await createRun(repo, owner ? "owner" : "demo");
  return Response.json({ id: run.id, state: run.state }, { status: 201 });
});
