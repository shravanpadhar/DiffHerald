import { requireBearer } from "@/lib/auth/bearer";
import { blueskyConfigured } from "@/lib/env";
import { AppError, route } from "@/lib/errors";
import { duePosts, markStale, publishBluesky } from "@/lib/publish/bluesky";

export const maxDuration = 60;

export const POST = route(async (req: Request) => {
  requireBearer(req, "CRON_SECRET");
  await markStale();
  if (!blueskyConfigured()) return Response.json({ published: 0, problems: [], note: "Bluesky is not set up." });
  let published = 0;
  const problems: string[] = [];
  for (const id of await duePosts()) {
    try { await publishBluesky(id); published++; } catch (e) { problems.push(e instanceof AppError ? e.code : "INTERNAL"); }
  }
  return Response.json({ published, problems });
});
