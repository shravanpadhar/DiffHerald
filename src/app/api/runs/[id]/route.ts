import { AppError, route } from "@/lib/errors";
import { isOwner } from "@/lib/auth/session";
import { getRun, runView } from "@/lib/db/queries";

export const GET = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const run = await getRun((await params).id);
  // A private run looks the same as a missing one.
  if (!run.public && !(await isOwner(req))) throw new AppError("NOT_FOUND", "Run not found.", 404);
  return Response.json(await runView(run));
});
