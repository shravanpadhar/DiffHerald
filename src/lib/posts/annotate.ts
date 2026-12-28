import type { Claim } from "./receipts";

export type Piece = { text: string; receipt: number | null };
export type Line = { pieces: Piece[]; receipts: number[] };

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Splits a post into lines, and each line into plain and receipted pieces. Receipt numbers are claim indexes. */
export function annotate(text: string, claims: Claim[]): Line[] {
  const ranges: { from: number; to: number; receipt: number }[] = [];
  claims.forEach((c, receipt) => {
    const words = c.span.trim().split(/\s+/).filter(Boolean);
    const m = words.length ? new RegExp(words.map(escapeRe).join("\\s+"), "i").exec(text) : null;
    if (m && !ranges.some((r) => m.index < r.to && r.from < m.index + m[0].length)) ranges.push({ from: m.index, to: m.index + m[0].length, receipt });
  });
  ranges.sort((a, b) => a.from - b.from);

  let at = 0;
  return text.split("\n").map((line) => {
    const start = at, end = at + line.length;
    at = end + 1;
    const pieces: Piece[] = [], receipts: number[] = [];
    let pos = start;
    for (const r of ranges) {
      const from = Math.max(r.from, start), to = Math.min(r.to, end);
      if (from >= to) continue;
      if (from > pos) pieces.push({ text: text.slice(pos, from), receipt: null });
      pieces.push({ text: text.slice(from, to), receipt: r.receipt });
      if (r.from >= start) receipts.push(r.receipt);
      pos = to;
    }
    if (pos < end) pieces.push({ text: text.slice(pos, end), receipt: null });
    return { pieces, receipts };
  });
}
