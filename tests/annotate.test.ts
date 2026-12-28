import { expect, it } from "vitest";
import { annotate } from "@/lib/posts/annotate";

const c = (span: string) => ({ span, evidenceId: "E1", quote: "q" });
it("keeps the text and puts each receipt on its first line", () => {
  const text = "CI went (from 14 to 3).\n\nIt also\nspans lines.";
  const lines = annotate(text, [c("FROM 14 to 3"), c("also spans"), c("missing")]);
  expect(lines.map((l) => l.pieces.map((p) => p.text).join("")).join("\n")).toBe(text);
  expect(lines.map((l) => l.receipts)).toEqual([[0], [], [1], []]);
  expect(lines[3].pieces[0]).toEqual({ text: "spans", receipt: 1 });
});
it("does not overlap receipts", () => expect(annotate("a b c", [c("a b"), c("b c")])[0].receipts).toEqual([0]));
