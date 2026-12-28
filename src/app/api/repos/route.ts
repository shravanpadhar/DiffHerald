import { notInArray } from "drizzle-orm";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { repos } from "@/lib/db/schema";
import { AppError, readJson, route } from "@/lib/errors";
import { parseRepo } from "@/lib/evidence/github";

const Body = z.object({ repos: z.array(z.string()).max(30) });

export const PUT = route(async (req: Request) => {
  await requireOwner(req);
  const b = Body.safeParse(await readJson(req));
  if (!b.success) throw new AppError("BAD_REQUEST", "Send a list of repos.");
  const names = [...new Set(b.data.repos.map(parseRepo))];
  if (names.length) await db().insert(repos).values(names.map((fullName) => ({ fullName }))).onConflictDoUpdate({ target: repos.fullName, set: { enabled: true } });
  // Disabled, not deleted, so last_planned_at survives.
  await db().update(repos).set({ enabled: false }).where(names.length ? notInArray(repos.fullName, names) : undefined);
  return Response.json({ repos: names });
});
