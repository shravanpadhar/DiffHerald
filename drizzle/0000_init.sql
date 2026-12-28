CREATE TABLE "repos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"last_planned_at" timestamp with time zone,
	CONSTRAINT "repos_full_name_unique" UNIQUE("full_name")
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"repo_full_name" text NOT NULL,
	"source" text NOT NULL,
	"state" text DEFAULT 'created' NOT NULL,
	"locked_until" timestamp with time zone,
	"error_code" text,
	"public" boolean DEFAULT false NOT NULL,
	"angles" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"skipped_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "evidence" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL REFERENCES "runs"("id") ON DELETE CASCADE,
	"ref" text NOT NULL,
	"kind" text NOT NULL,
	"external_id" text NOT NULL,
	"url" text NOT NULL,
	"text" text NOT NULL,
	"happened_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL REFERENCES "runs"("id") ON DELETE CASCADE,
	"channel" text NOT NULL,
	"text" text NOT NULL,
	"hooks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"hook_percentile" real,
	"problems" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"scheduled_for" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"draft_id" uuid NOT NULL REFERENCES "drafts"("id") ON DELETE CASCADE,
	"evidence_id" uuid NOT NULL REFERENCES "evidence"("id") ON DELETE CASCADE,
	"span" text NOT NULL,
	"quote" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "publications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"draft_id" uuid NOT NULL REFERENCES "drafts"("id") ON DELETE CASCADE,
	"status" text NOT NULL,
	"remote_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "publications_draft_id_unique" UNIQUE("draft_id")
);
--> statement-breakpoint
CREATE TABLE "llm_calls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid REFERENCES "runs"("id") ON DELETE CASCADE,
	"purpose" text NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"input_tokens" integer,
	"output_tokens" integer,
	"latency_ms" integer NOT NULL,
	"ok" boolean NOT NULL,
	"error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "counters" (
	"key" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer NOT NULL,
	CONSTRAINT "counters_key_window_start_pk" PRIMARY KEY("key","window_start")
);
--> statement-breakpoint
CREATE TABLE "voice_profile" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"samples" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "runs_created_at_idx" ON "runs" ("created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "evidence_run_kind_external_idx" ON "evidence" ("run_id","kind","external_id");
--> statement-breakpoint
CREATE INDEX "drafts_run_id_idx" ON "drafts" ("run_id");
--> statement-breakpoint
CREATE INDEX "drafts_status_scheduled_idx" ON "drafts" ("status","scheduled_for");
--> statement-breakpoint
CREATE INDEX "claims_draft_id_idx" ON "claims" ("draft_id");
--> statement-breakpoint
CREATE INDEX "claims_evidence_id_idx" ON "claims" ("evidence_id");
--> statement-breakpoint
CREATE INDEX "llm_calls_run_id_idx" ON "llm_calls" ("run_id");
