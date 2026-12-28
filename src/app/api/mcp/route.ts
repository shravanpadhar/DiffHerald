import { createMcpHandler } from "mcp-handler";
import { after } from "next/server";
import { z } from "zod";
import { requireBearer } from "@/lib/auth/bearer";
import { checkPost } from "@/lib/ai/pipeline";
import { deskDrafts, getRun, runView } from "@/lib/db/queries";
import { AppError, errorResponse } from "@/lib/errors";
import { parseRepo } from "@/lib/evidence/github";
import { percentile } from "@/lib/hooks/model";
import { validatePost } from "@/lib/posts/validate";
import { reserveRun } from "@/lib/runs/limits";
import { createRun, finishRun } from "@/lib/runs/step";

export const maxDuration = 300;

const text = (v: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(v) }] });
async function safe(fn: () => Promise<unknown>) {
  try { return text(await fn()); } catch (e) {
    return { ...text({ error: e instanceof AppError ? { code: e.code, message: e.message } : { code: "INTERNAL", message: "Something went wrong." } }), isError: true };
  }
}

// There is no approve or publish tool, on purpose: a person does that at the desk.
const handler = createMcpHandler((server) => {
  server.registerTool("create_run", {
    title: "Draft posts for a repo",
    description: "Read a public GitHub repo and start drafting posts. Returns a run ID at once; call get_run until the state is done, no_story, blocked or failed.",
    inputSchema: z.object({ repo: z.string().max(200) }),
  }, ({ repo }) => safe(async () => {
    const name = parseRepo(repo);
    await reserveRun("mcp");
    const run = await createRun(name, "mcp");
    after(() => finishRun(run.id, { deadline: Date.now() + 200_000 }).catch(() => undefined));
    return { id: run.id, state: run.state };
  }));

  server.registerTool("get_run", {
    title: "Get a run", description: "Evidence, drafts, receipts and trace of one run. Read-only.",
    inputSchema: z.object({ id: z.string().max(50) }),
  }, ({ id }) => safe(async () => runView(await getRun(id))));

  server.registerTool("list_drafts", {
    title: "List drafts", description: "Drafts at the owner desk, optionally by status. Read-only.",
    inputSchema: z.object({ status: z.enum(["draft", "blocked", "approved", "scheduled", "published", "rejected"]).optional() }),
  }, ({ status }) => safe(async () => (await deskDrafts(status ? [status] : undefined)).map(({ id, repo, channel, text, status, problems }) => ({ id, repo, channel, text, status, problems }))));

  server.registerTool("check_post", {
    title: "Check a post",
    description: "Check length, hashtags and bait for one channel. Send claims and evidence too, and the receipts are checked as well. Read-only.",
    inputSchema: z.object({
      text: z.string().max(5000), channel: z.enum(["x", "bluesky", "linkedin"]),
      claims: z.array(z.object({ span: z.string().max(2000), evidenceId: z.string().max(50), quote: z.string().max(400) })).max(20).optional(),
      evidence: z.array(z.object({ id: z.string().max(50), text: z.string().max(2000) })).max(20).optional(),
    }),
  }, ({ text, channel, claims, evidence }) => safe(async () => {
    if (!claims && !evidence) return validatePost(text, channel);
    const at = new Date().toISOString();
    return checkPost(text, channel, claims ?? [], (evidence ?? []).map((e) => ({ ...e, kind: "note" as const, externalId: e.id, url: "", happenedAt: at })));
  }));

  server.registerTool("score_hooks", {
    title: "Score openings", description: "Compare up to five openings for the same story. The signal reflects Hacker News titles, not reach on X. Read-only.",
    inputSchema: z.object({ hooks: z.array(z.string().min(1).max(300)).min(1).max(5) }),
  }, ({ hooks }) => safe(async () => hooks.map((h) => ({ text: h, percentile: percentile(h) ?? "Not measured yet" }))));
});

async function guarded(req: Request): Promise<Response> {
  try { requireBearer(req, "MCP_TOKEN"); } catch (e) { return errorResponse(e); }
  return handler(req);
}
export { guarded as GET, guarded as POST };
