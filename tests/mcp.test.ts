import { beforeEach, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ after: vi.fn() }));
import { POST } from "@/app/api/mcp/route";
import { request, SECRETS, stubEnv } from "./helpers";

beforeEach(() => stubEnv());
async function rpc(method: string, params: unknown, token = SECRETS.MCP_TOKEN) {
  const res = await POST(request("/api/mcp", { body: { jsonrpc: "2.0", id: 1, method, params }, headers: { authorization: `Bearer ${token}`, accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" } }));
  const text = await res.text();
  return { status: res.status, text };
}

it("refuses a wrong token", async () => expect((await rpc("tools/list", {}, "wrong")).status).toBe(401));
it("lists five tools and none that publishes or approves", async () => {
  const { status, text } = await rpc("tools/list", {});
  expect(status).toBe(200);
  for (const t of ["create_run", "get_run", "list_drafts", "check_post", "score_hooks"]) expect(text).toContain(`"name":"${t}"`);
  expect(text).not.toMatch(/"name":"[^"]*(publish|approve)/);
});
it("checks a post", async () => expect((await rpc("tools/call", { name: "check_post", arguments: { text: "Like if you agree", channel: "x" } })).text).toContain("ENGAGEMENT_BAIT"));
