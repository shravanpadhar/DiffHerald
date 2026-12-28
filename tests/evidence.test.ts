import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanEvidence } from "@/lib/evidence/filter";
import { collect, parseRepo } from "@/lib/evidence/github";
import { commit, github, stubEnv, type GithubFake } from "./helpers";

beforeEach(() => stubEnv());
const serve = (g: GithubFake) => { const f = vi.fn(async (u: string) => github(u, g)); vi.stubGlobal("fetch", f); return f; };

describe("repo name", () => {
  it.each(["vercel/next.js", "https://github.com/vercel/next.js", "github.com/vercel/next.js.git", "https://github.com/vercel/next.js/tree/canary"])("accepts %s", (s) => expect(parseRepo(s)).toBe("vercel/next.js"));
  it.each(["", "vercel", "a/b/c", "a/..", "https://evil.test/a/b", "a/b?x=1", "../../etc", 5, null])("refuses %s", (s) => expect(() => parseRepo(s)).toThrow(/owner\/name/));
});

describe("collector", () => {
  it("reads a normal repo and calls only api.github.com", async () => {
    const f = serve({
      commits: [commit("aaaaaaa1", "feat: add export to CSV"), commit("aaaaaaa2", "Merge pull request #4 from x/y"), commit("aaaaaaa3", "Bump lodash from 1 to 2", { author: { login: "dependabot[bot]", type: "Bot" } }), commit("aaaaaaa4", "typo")],
      releases: [{ id: 1, html_url: "https://github.com/acme/app/releases/1", tag_name: "v1.2.0", name: null, body: "Exports", draft: false, published_at: "2026-12-01T00:00:00Z", author: null }],
      pulls: [{ number: 7, html_url: "https://github.com/acme/app/pull/7", title: "Add dark theme", body: null, merged_at: "2026-12-02T00:00:00Z", user: null, base: { ref: "main" } }, { number: 8, html_url: "x", title: "Closed without merge", body: null, merged_at: null, user: null, base: { ref: "main" } }],
    });
    const { items } = await collect("acme/app");
    const { kept, skipped } = cleanEvidence(items);
    expect(kept.map((k) => k.kind)).toEqual(["release", "pr", "commit"]);
    expect(skipped).toHaveLength(3);
    for (const [u] of f.mock.calls) expect(new URL(u).host).toBe("api.github.com");
  });
  it("handles an empty repo", async () => { serve({ emptyRepo: true }); expect((await collect("acme/app")).items).toEqual([]); });
  it("explains a missing repo", async () => { serve({ status: 404 }); await expect(collect("acme/app")).rejects.toMatchObject({ code: "REPO_NOT_FOUND", message: "Repo not found, or it is private." }); });
  it("shows the reset time when GitHub limits us", async () => {
    serve({ status: 403, headers: { "x-ratelimit-reset": "1798500000" } });
    await expect(collect("acme/app")).rejects.toMatchObject({ code: "GITHUB_LIMIT", retryAt: new Date(1798500000_000).toISOString() });
  });
});

describe("filter", () => {
  const item = (text: string, i = 0) => ({ kind: "commit" as const, externalId: String(i), url: "u", text, happenedAt: `2026-12-${10 + i}T00:00:00Z`, author: "ann", isBot: false, parents: 1 });
  it("keeps the best 12, newest first within a type", () => {
    const { kept } = cleanEvidence([...Array(15).keys()].map((i) => item(i === 3 ? "feat: a new thing here" : "refactor the old module", i)));
    expect(kept).toHaveLength(12);
    expect(kept.slice(0, 2).map((k) => k.externalId)).toEqual(["3", "14"]);
  });
  it("cuts to 300 characters and removes secrets and trailers", () => {
    const { kept } = cleanEvidence([item(`fix: hide pass${"word=abcdef123"} here\n\nCo-Authored-By: Bo <bo@example.com>\n${"🚀".repeat(400)}`)]);
    expect([...kept[0].text].length).toBeLessThanOrEqual(300);
    expect(kept[0].text).toContain("[removed]");
    expect(kept[0].text).not.toContain("bo@example.com");
    expect(kept[0].text.isWellFormed()).toBe(true);
  });
});
