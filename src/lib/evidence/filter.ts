import type { EvidenceKind } from "../types";
import { removeSecrets } from "./secrets";

export type RawItem = {
  kind: EvidenceKind; externalId: string; url: string; text: string; happenedAt: string; author: string; isBot: boolean; parents: number;
};
export type CleanItem = Pick<RawItem, "kind" | "externalId" | "url" | "text" | "happenedAt">;

const MERGE = /^merge (pull request|branch|remote-tracking|tag)\b/i;
const DEPS = /^(?:(?:build|chore|fix|ci)\((?:deps|deps-dev|dependencies)\)|bump \S+ (?:from|to|and)|update dependency|chore: (?:bump|update) (?:deps|dependencies)|(?:build|chore)(?:\([^)]*\))?: bump )/i;
const TRAILERS = /^(?:co-authored-by|signed-off-by|reviewed-by|claude-session|change-id):.*$/gim;

const cut = (s: string, n: number) => [...s].slice(0, n).join("").trim();

function rank(i: RawItem): number {
  if (i.kind === "release") return 0;
  if (i.kind === "pr") return 1;
  if (/^feat\b/i.test(i.text)) return 2;
  if (/^perf\b/i.test(i.text)) return 3;
  if (/^fix\b/i.test(i.text)) return 4;
  return 5;
}

export function isNoise(i: RawItem): boolean {
  return i.isBot || /\[bot\]$|^(dependabot|renovate)/i.test(i.author) || i.parents > 1
    || MERGE.test(i.text) || DEPS.test(i.text) || i.text.trim().length < 12;
}

/** Secrets go first, then the cut, so half a key can never survive the cut. */
export function cleanEvidence(items: RawItem[], max = 12): { kept: CleanItem[]; skipped: RawItem[] } {
  const cleaned = items.map((i) => ({ ...i, text: removeSecrets(i.text.replace(/\r/g, "").replace(TRAILERS, "").trim()) }));
  const skipped = cleaned.filter(isNoise);
  const kept = cleaned.filter((i) => !isNoise(i))
    .sort((a, b) => rank(a) - rank(b) || b.happenedAt.localeCompare(a.happenedAt))
    .slice(0, max)
    .map(({ kind, externalId, url, text, happenedAt }) => ({ kind, externalId, url, text: cut(text, 300), happenedAt }));
  return { kept, skipped: skipped.map((i) => ({ ...i, text: cut(i.text, 300) })) };
}
