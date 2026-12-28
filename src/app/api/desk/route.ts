import { asc } from "drizzle-orm";
import { requireOwner } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { deskDrafts, voiceSamples } from "@/lib/db/queries";
import { repos } from "@/lib/db/schema";
import { blueskyConfigured } from "@/lib/env";
import { route } from "@/lib/errors";

export const GET = route(async (req: Request) => {
  await requireOwner(req);
  const [drafts, voice, repoRows] = await Promise.all([deskDrafts(), voiceSamples(), db().select().from(repos).orderBy(asc(repos.fullName))]);
  return Response.json({ drafts, voice, repos: repoRows.filter((r) => r.enabled).map((r) => r.fullName), bluesky: blueskyConfigured() });
});
