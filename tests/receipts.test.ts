import { describe, expect, it } from "vitest";
import { examples } from "@/data/examples";
import { checkPost } from "@/lib/ai/pipeline";
import { checkDuplicate, similarity } from "@/lib/posts/duplicates";
import { checkReceipts } from "@/lib/posts/receipts";

const evidence = [{ id: "E1", text: "perf(ci): cache pnpm store, CI drops from 14 min to 3 min" }];
const claim = { span: "from 14 min to 3 min", evidenceId: "E1", quote: "CI drops from 14 min to 3 min" };
const codes = (post: string, claims = [claim], ev = evidence) => checkReceipts(post, claims, ev).map((p) => p.code);

describe("receipt checker", () => {
  it("passes a supported post", () => expect(codes("CI went from 14 min to 3 min with one cache.")).toEqual([]));
  it("fails a wrong number", () => expect(codes("CI went from 14 min to 2 min.", [{ ...claim, span: "from 14 min to 2 min" }])).toContain("NUMBER_NOT_IN_QUOTE"));
  it("fails a number outside a claim", () => expect(codes("CI went from 14 min to 3 min. That is 78% less.")).toContain("NUMBER_WITHOUT_RECEIPT"));
  it("fails a missing quote", () => expect(codes("CI went from 14 min to 3 min.", [{ ...claim, quote: "CI is now instant" }])).toContain("QUOTE_NOT_FOUND"));
  it("fails unknown evidence", () => expect(codes("CI went from 14 min to 3 min.", [{ ...claim, evidenceId: "E9" }])).toContain("UNKNOWN_EVIDENCE"));
  it("fails an unsupported 'fastest'", () => expect(codes("The fastest CI. It went from 14 min to 3 min.")).toContain("RESULT_WITHOUT_RECEIPT"));
  it("fails a span that is not in the post", () => expect(codes("We cached the store.")).toContain("SPAN_NOT_IN_POST"));
  it("fails a post without claims", () => expect(codes("We cached the store.", [])).toEqual(["NO_RECEIPTS"]));
});

describe("duplicates", () => {
  it("flags a near copy", () => expect(checkDuplicate("we cached the pnpm store and the build got shorter today", ["We cached the pnpm store, and the build got shorter today!"])[0].code).toBe("DUPLICATE"));
  it("ignores a different post", () => expect(checkDuplicate("a new parser for dates", ["we cached the pnpm store and the build got shorter"])).toEqual([]));
  it("handles empty text", () => expect(similarity("", "")).toBe(0));
});

describe("saved examples", () => {
  for (const run of examples) {
    for (const d of run.drafts) it(`${run.repo} on ${d.channel} has valid receipts`, () => expect(checkPost(d.text, d.channel, d.claims, run.evidence)).toEqual([]));
    it(`${run.repo} hooks have valid receipts`, () => {
      for (const h of run.drafts[0].hooks) expect([h.text, checkReceipts(h.text, h.claims, run.evidence)]).toEqual([h.text, []]);
    });
  }
});
