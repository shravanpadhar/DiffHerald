import { boolean, index, integer, jsonb, pgTable, primaryKey, real, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { Angle, Channel, DraftStatus, EvidenceKind, Hook, RunSource, RunState } from "../types";
import type { Problem } from "../posts/receipts";

const id = () => uuid("id").primaryKey().defaultRandom();
const at = (name: string) => timestamp(name, { withTimezone: true });

export const repos = pgTable("repos", {
  id: id(),
  fullName: text("full_name").notNull().unique(),
  enabled: boolean("enabled").notNull().default(true),
  lastPlannedAt: at("last_planned_at"),
});

export const runs = pgTable("runs", {
  id: id(),
  repoFullName: text("repo_full_name").notNull(),
  source: text("source").$type<RunSource>().notNull(),
  state: text("state").$type<RunState>().notNull().default("created"),
  lockedUntil: at("locked_until"),
  errorCode: text("error_code"),
  public: boolean("public").notNull().default(false),
  angles: jsonb("angles").$type<Angle[]>().notNull().default([]),
  skippedCount: integer("skipped_count").notNull().default(0),
  createdAt: at("created_at").notNull().defaultNow(),
  finishedAt: at("finished_at"),
}, (t) => [index("runs_created_at_idx").on(t.createdAt)]);

export const evidence = pgTable("evidence", {
  id: id(),
  runId: uuid("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
  ref: text("ref").notNull(),
  kind: text("kind").$type<EvidenceKind>().notNull(),
  externalId: text("external_id").notNull(),
  url: text("url").notNull(),
  text: text("text").notNull(),
  happenedAt: at("happened_at").notNull(),
}, (t) => [uniqueIndex("evidence_run_kind_external_idx").on(t.runId, t.kind, t.externalId)]);

export const drafts = pgTable("drafts", {
  id: id(),
  runId: uuid("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
  channel: text("channel").$type<Channel>().notNull(),
  text: text("text").notNull(),
  hooks: jsonb("hooks").$type<Hook[]>().notNull().default([]),
  hookPercentile: real("hook_percentile"),
  problems: jsonb("problems").$type<Problem[]>().notNull().default([]),
  status: text("status").$type<DraftStatus>().notNull().default("draft"),
  scheduledFor: at("scheduled_for"),
  version: integer("version").notNull().default(1),
}, (t) => [index("drafts_run_id_idx").on(t.runId), index("drafts_status_scheduled_idx").on(t.status, t.scheduledFor)]);

export const claims = pgTable("claims", {
  id: id(),
  draftId: uuid("draft_id").notNull().references(() => drafts.id, { onDelete: "cascade" }),
  evidenceId: uuid("evidence_id").notNull().references(() => evidence.id, { onDelete: "cascade" }),
  span: text("span").notNull(),
  quote: text("quote").notNull(),
}, (t) => [index("claims_draft_id_idx").on(t.draftId), index("claims_evidence_id_idx").on(t.evidenceId)]);

export const publications = pgTable("publications", {
  id: id(),
  draftId: uuid("draft_id").notNull().unique().references(() => drafts.id, { onDelete: "cascade" }),
  status: text("status").$type<"publishing" | "published" | "unknown">().notNull(),
  remoteUrl: text("remote_url"),
  createdAt: at("created_at").notNull().defaultNow(),
});

export const llmCalls = pgTable("llm_calls", {
  id: id(),
  runId: uuid("run_id").references(() => runs.id, { onDelete: "cascade" }),
  purpose: text("purpose").notNull(),
  provider: text("provider").notNull(),
  model: text("model").notNull(),
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  latencyMs: integer("latency_ms").notNull(),
  ok: boolean("ok").notNull(),
  errorCode: text("error_code"),
  createdAt: at("created_at").notNull().defaultNow(),
}, (t) => [index("llm_calls_run_id_idx").on(t.runId)]);

export const counters = pgTable("counters", {
  key: text("key").notNull(),
  windowStart: at("window_start").notNull(),
  count: integer("count").notNull(),
}, (t) => [primaryKey({ columns: [t.key, t.windowStart] })]);

export const voiceProfile = pgTable("voice_profile", {
  id: integer("id").primaryKey().default(1),
  samples: jsonb("samples").$type<string[]>().notNull().default([]),
  updatedAt: at("updated_at").notNull().defaultNow(),
});
