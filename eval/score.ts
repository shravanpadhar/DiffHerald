import { checkReceipts } from "../src/lib/posts/receipts";
import type { EvidenceView } from "../src/lib/types";

const facts = (text: string) => checkReceipts(text, [], [])
  .filter((p) => p.code === "NUMBER_WITHOUT_RECEIPT" || p.code === "RESULT_WITHOUT_RECEIPT").map((p) => p.detail);

/**
 * Numbers and result words that appear nowhere in the evidence.
 * Used the same way for both arms, so the baseline is not punished for having no claims.
 */
export function unsupported(text: string, evidence: EvidenceView[]): string[] {
  const known = new Set(evidence.flatMap((e) => facts(e.text)));
  return [...new Set(facts(text).filter((f) => !known.has(f)))];
}

export const median = (v: number[]) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

export type Arm = { posts: number; unsupported: number; blocked: number | null; firstTryPass: number | null; medianMs: number | null; tokens: number };
export type EvalResults = {
  measuredAt: string; model: string; cases: number; noStory: number;
  arms: { baseline: Arm; diffherald: Arm };
  failures: { caseId: string; arm: "baseline" | "diffherald"; text: string; detail: string }[];
  human: null | Record<"baseline" | "diffherald", { labelled: number; supported: number }>;
};
