import "server-only";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { AppError } from "../errors";
import type { Claim } from "../posts/receipts";
import type { DeskDraft, DraftStatus, DraftView, EvidenceView, RunView } from "../types";
import { db } from "./client";
import { claims, drafts, evidence, llmCalls, publications, runs, voiceProfile } from "./schema";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID.test(s);
const notFound = (what: string) => new AppError("NOT_FOUND", `${what} not found.`, 404);

export type RunRow = typeof runs.$inferSelect;
type EvidenceRow = typeof evidence.$inferSelect;
type DraftRow = typeof drafts.$inferSelect;

export async function getRun(id: string): Promise<RunRow> {
  const [r] = isUuid(id) ? await db().select().from(runs).where(eq(runs.id, id)) : [];
  if (!r) throw notFound("Run");
  return r;
}

const refNumber = (e: { ref: string }) => Number(e.ref.slice(1));
export const evidenceRows = async (runId: string): Promise<EvidenceRow[]> =>
  (await db().select().from(evidence).where(eq(evidence.runId, runId))).sort((a, b) => refNumber(a) - refNumber(b));
export const toEvidence = (e: EvidenceRow): EvidenceView =>
  ({ id: e.ref, kind: e.kind, externalId: e.externalId, url: e.url, text: e.text, happenedAt: e.happenedAt.toISOString() });

const toDraft = (d: DraftRow, c: Claim[]): DraftView => ({
  id: d.id, channel: d.channel, text: d.text, claims: c, hooks: d.hooks, hookPercentile: d.hookPercentile, problems: d.problems,
  status: d.status, version: d.version, scheduledFor: d.scheduledFor?.toISOString() ?? null,
});

async function claimsFor(draftIds: string[]): Promise<Map<string, Claim[]>> {
  const out = new Map<string, Claim[]>(draftIds.map((id) => [id, []]));
  if (!draftIds.length) return out;
  const rows = await db().select({ draftId: claims.draftId, span: claims.span, quote: claims.quote, ref: evidence.ref })
    .from(claims).innerJoin(evidence, eq(claims.evidenceId, evidence.id)).where(inArray(claims.draftId, draftIds));
  for (const r of rows) out.get(r.draftId)!.push({ span: r.span, quote: r.quote, evidenceId: r.ref });
  return out;
}

const ORDER = { x: 0, bluesky: 1, linkedin: 2 };
export async function draftsOf(runId: string): Promise<DraftView[]> {
  const rows = await db().select().from(drafts).where(eq(drafts.runId, runId));
  const c = await claimsFor(rows.map((d) => d.id));
  return rows.map((d) => toDraft(d, c.get(d.id)!)).sort((a, b) => ORDER[a.channel] - ORDER[b.channel]);
}

export async function runView(run: RunRow): Promise<RunView> {
  const [ev, dr, trace] = await Promise.all([
    evidenceRows(run.id), draftsOf(run.id), db().select().from(llmCalls).where(eq(llmCalls.runId, run.id)).orderBy(asc(llmCalls.createdAt)),
  ]);
  return {
    id: run.id, repo: run.repoFullName, state: run.state, errorCode: run.errorCode, skippedCount: run.skippedCount, createdAt: run.createdAt.toISOString(),
    evidence: ev.map(toEvidence), drafts: dr,
    trace: trace.map((t) => ({ purpose: t.purpose, provider: t.provider, model: t.model, inputTokens: t.inputTokens, outputTokens: t.outputTokens, latencyMs: t.latencyMs, ok: t.ok, errorCode: t.errorCode })),
  };
}

/** Replaces the stored receipts of one draft. Claims with an unknown evidence ID cannot be stored; the checker has already reported them. */
export async function saveClaims(draftId: string, list: Claim[], rows: EvidenceRow[]) {
  const byRef = new Map(rows.map((e) => [e.ref, e.id]));
  await db().delete(claims).where(eq(claims.draftId, draftId));
  const values = list.flatMap((c) => { const e = byRef.get(c.evidenceId); return e ? [{ draftId, evidenceId: e, span: c.span, quote: c.quote }] : []; });
  if (values.length) await db().insert(claims).values(values);
}

export async function getDraft(id: string): Promise<{ draft: DraftView; run: RunRow; evidence: EvidenceRow[] }> {
  const [d] = isUuid(id) ? await db().select().from(drafts).where(eq(drafts.id, id)) : [];
  if (!d) throw notFound("Draft");
  const [run, ev, c] = await Promise.all([getRun(d.runId), evidenceRows(d.runId), claimsFor([d.id])]);
  return { draft: toDraft(d, c.get(d.id)!), run, evidence: ev };
}

/** The first receipt's source page. Added to a post when it is published. */
export const linkOf = (d: DraftView, ev: EvidenceView[]) => ev.find((e) => e.id === d.claims[0]?.evidenceId)?.url ?? null;

export async function deskDrafts(statuses?: DraftStatus[]): Promise<DeskDraft[]> {
  const rows = (await db().select().from(drafts).innerJoin(runs, eq(drafts.runId, runs.id)).leftJoin(publications, eq(publications.draftId, drafts.id))
    .where(inArray(runs.source, ["owner", "cron", "mcp"])).orderBy(desc(runs.createdAt)).limit(150))
    .filter((r) => r.runs.finishedAt && (!statuses || statuses.includes(r.drafts.status)));
  if (!rows.length) return [];
  const [c, ev] = await Promise.all([
    claimsFor(rows.map((r) => r.drafts.id)),
    db().select().from(evidence).where(inArray(evidence.runId, [...new Set(rows.map((r) => r.runs.id))])),
  ]);
  return rows.map((r) => {
    const d = toDraft(r.drafts, c.get(r.drafts.id)!);
    const e = ev.filter((x) => x.runId === r.runs.id).sort((a, b) => refNumber(a) - refNumber(b)).map(toEvidence);
    return { ...d, repo: r.runs.repoFullName, evidence: e, linkUrl: linkOf(d, e), publication: r.publications ? { status: r.publications.status, remoteUrl: r.publications.remoteUrl } : null };
  });
}

/** Posts the owner accepted before. Demo drafts never count as earlier posts. */
export async function previousPosts(exceptRunId: string): Promise<string[]> {
  const rows = await db().select({ text: drafts.text, runId: drafts.runId }).from(drafts).innerJoin(runs, eq(drafts.runId, runs.id))
    .where(inArray(drafts.status, ["approved", "scheduled", "published"])).orderBy(desc(runs.createdAt)).limit(60);
  return rows.filter((r) => r.runId !== exceptRunId).map((r) => r.text).slice(0, 50);
}

export async function voiceSamples(): Promise<string[]> {
  return (await db().select().from(voiceProfile).where(eq(voiceProfile.id, 1)))[0]?.samples ?? [];
}
