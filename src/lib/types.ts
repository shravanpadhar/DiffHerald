import type { Claim, Problem } from "./posts/receipts";

export const CHANNELS = ["x", "bluesky", "linkedin"] as const;
export type Channel = (typeof CHANNELS)[number];

export const RUN_STATES = ["created", "collected", "angled", "drafted", "checked", "done", "no_story", "blocked", "failed"] as const;
export type RunState = (typeof RUN_STATES)[number];
export const isFinal = (s: RunState) => s === "done" || s === "no_story" || s === "blocked" || s === "failed";

export type RunSource = "demo" | "owner" | "cron" | "mcp";
export type DraftStatus = "draft" | "blocked" | "approved" | "scheduled" | "published" | "rejected";
export type EvidenceKind = "commit" | "release" | "pr" | "note";

export type Angle = { title: string; why: string; evidenceIds: string[] };
export type Hook = { text: string; claims: Claim[]; percentile: number | null };

/** Evidence as the UI sees it. `id` is the short reference (E1) that claims use. */
export type EvidenceView = { id: string; kind: EvidenceKind; externalId: string; url: string; text: string; happenedAt: string };
export type DraftView = {
  id: string; channel: Channel; text: string; claims: Claim[]; hooks: Hook[]; hookPercentile: number | null;
  problems: Problem[]; status: DraftStatus; version: number; scheduledFor: string | null;
};
export type TraceRow = {
  purpose: string; provider: string; model: string; inputTokens: number | null; outputTokens: number | null;
  latencyMs: number; ok: boolean; errorCode: string | null;
};
export type RunView = {
  id: string; repo: string; state: RunState; errorCode: string | null; skippedCount: number; createdAt: string;
  evidence: EvidenceView[]; drafts: DraftView[]; trace: TraceRow[];
  /** Set only on saved examples: says how the text was made. */
  provenance?: string;
};
export type DeskDraft = DraftView & {
  repo: string; evidence: EvidenceView[]; linkUrl: string | null;
  publication: { status: "publishing" | "published" | "unknown"; remoteUrl: string | null } | null;
};
