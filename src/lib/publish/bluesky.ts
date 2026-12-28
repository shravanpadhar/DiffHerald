import "server-only";
import { AtpAgent, RichText } from "@atproto/api";
import { and, eq, inArray, lt } from "drizzle-orm";
import { db } from "../db/client";
import { getDraft, linkOf, toEvidence } from "../db/queries";
import { drafts, publications } from "../db/schema";
import { requireEnv } from "../env";
import { AppError } from "../errors";

const graphemes = (s: string) => [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(s)].length;

/** A short clickable label instead of a 90-character commit URL. */
export function withReceiptLink(text: string, url: string | null): { text: string; link: { start: number; end: number; url: string } | null } {
  const label = "See the receipt";
  if (!url || graphemes(`${text}\n\n${label}`) > 300) return { text, link: null };
  const bytes = (s: string) => new TextEncoder().encode(s).length;
  const start = bytes(`${text}\n\n`);
  return { text: `${text}\n\n${label}`, link: { start, end: start + bytes(label), url } };
}

async function prepare(text: string, url: string | null) {
  const handle = requireEnv("BLUESKY_HANDLE");
  const agent = new AtpAgent({ service: "https://bsky.social" });
  await agent.login({ identifier: handle, password: requireEnv("BLUESKY_APP_PASSWORD") });
  const full = withReceiptLink(text, url);
  const rt = new RichText({ text: full.text });
  await rt.detectFacets(agent);
  const facets = [...(rt.facets ?? [])];
  if (full.link) facets.push({ $type: "app.bsky.richtext.facet", index: { byteStart: full.link.start, byteEnd: full.link.end }, features: [{ $type: "app.bsky.richtext.facet#link", uri: full.link.url }] });
  return async () => {
    const { uri } = await agent.post({ text: rt.text, facets, createdAt: new Date().toISOString() });
    return `https://bsky.app/profile/${handle}/post/${uri.split("/").pop()}`;
  };
}

/**
 * The insert into `publications` is the claim: only one caller can win it.
 * Before the post request, an error means nothing was sent, so the claim is released.
 * After it starts, any error leaves the status `unknown`, because the post may exist.
 */
export async function publishBluesky(draftId: string, version?: number): Promise<string> {
  const { draft, evidence } = await getDraft(draftId);
  if (draft.channel !== "bluesky") throw new AppError("WRONG_CHANNEL", "Only Bluesky posts can be published from here.");
  if (version !== undefined && draft.version !== version) throw new AppError("STALE_VERSION", "This draft changed. Reload it first.", 409);
  if (draft.status !== "approved" && draft.status !== "scheduled") throw new AppError("NOT_APPROVED", "Approve this draft first.", 409);
  const [claim] = await db().insert(publications).values({ draftId, status: "publishing" }).onConflictDoNothing().returning();
  if (!claim) throw new AppError("ALREADY_PUBLISHING", "This post is already published or being published.", 409);

  let send: () => Promise<string>;
  try { send = await prepare(draft.text, linkOf(draft, evidence.map(toEvidence))); } catch (e) {
    await db().delete(publications).where(eq(publications.id, claim.id));
    if (e instanceof AppError) throw e;
    throw new AppError("BLUESKY_LOGIN", "Could not sign in to Bluesky. Nothing was posted. Check the handle and app password.", 502);
  }
  let url: string;
  try { url = await send(); } catch {
    await db().update(publications).set({ status: "unknown" }).where(eq(publications.id, claim.id));
    throw new AppError("PUBLISH_UNKNOWN", "Bluesky did not confirm the post. Look at your profile before you do anything else.", 502);
  }
  await db().update(publications).set({ status: "published", remoteUrl: url }).where(eq(publications.id, claim.id));
  await db().update(drafts).set({ status: "published" }).where(eq(drafts.id, draftId));
  return url;
}

/** A crash can leave `publishing` behind. It is never retried automatically. */
export async function markStale() {
  await db().update(publications).set({ status: "unknown" })
    .where(and(eq(publications.status, "publishing"), lt(publications.createdAt, new Date(Date.now() - 10 * 60_000))));
}

export async function duePosts(): Promise<string[]> {
  const rows = await db().select({ id: drafts.id, taken: publications.id }).from(drafts).leftJoin(publications, eq(publications.draftId, drafts.id))
    .where(and(inArray(drafts.status, ["scheduled"]), eq(drafts.channel, "bluesky"), lt(drafts.scheduledFor, new Date()))).limit(20);
  return rows.filter((r) => !r.taken).map((r) => r.id).slice(0, 5);
}
