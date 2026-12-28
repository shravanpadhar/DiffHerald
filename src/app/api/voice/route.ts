import { z } from "zod";
import { requireOwner } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { voiceProfile } from "@/lib/db/schema";
import { AppError, readJson, route } from "@/lib/errors";

const Body = z.object({ samples: z.array(z.string().trim().min(1).max(3000)).max(5) });

export const PUT = route(async (req: Request) => {
  await requireOwner(req);
  const b = Body.safeParse(await readJson(req));
  if (!b.success) throw new AppError("BAD_REQUEST", "Send up to five posts.");
  const row = { samples: b.data.samples, updatedAt: new Date() };
  await db().insert(voiceProfile).values({ id: 1, ...row }).onConflictDoUpdate({ target: voiceProfile.id, set: row });
  return Response.json({ ok: true });
});
