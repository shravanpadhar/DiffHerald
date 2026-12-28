import { z } from "zod";
import { AppError, readJson, route } from "@/lib/errors";
import { hookScore } from "@/lib/hooks/features";
import { hookModel } from "@/lib/hooks/model";
import { enforce, visitorKey } from "@/lib/runs/limits";

const Body = z.object({ hooks: z.array(z.string().trim().min(1).max(300)).min(1).max(5) });

export const POST = route(async (req: Request) => {
  const b = Body.safeParse(await readJson(req, 5000));
  if (!b.success) throw new AppError("BAD_REQUEST", "Send 1 to 5 openings of at most 300 characters each.");
  const model = hookModel();
  if (!model) throw new AppError("NOT_MEASURED", "Not measured yet. The hook model has not been trained and added to this site.", 503);
  await enforce(`hooks:${visitorKey(req)}`, 60, 3_600_000, "You have scored a lot of hooks this hour. Try again later.");
  return Response.json({ results: b.data.hooks.map((text) => ({ text, percentile: hookScore(text, model).percentile })).sort((a, z) => z.percentile - a.percentile) });
});
