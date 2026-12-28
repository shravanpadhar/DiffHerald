import type { Problem } from "./receipts";

function trigrams(s: string): Set<string> {
  const w = s.toLowerCase().normalize("NFKC").match(/[\p{L}\p{N}]+/gu) ?? [];
  if (w.length < 3) return new Set(w.length ? [w.join(" ")] : []);
  return new Set(w.slice(2).map((x, i) => `${w[i]} ${w[i + 1]} ${x}`));
}

export function similarity(a: string, b: string): number {
  const A = trigrams(a), B = trigrams(b);
  if (!A.size || !B.size) return 0;
  let both = 0;
  for (const t of A) if (B.has(t)) both++;
  return both / (A.size + B.size - both);
}

export function checkDuplicate(text: string, previous: string[]): Problem[] {
  const top = Math.max(0, ...previous.slice(0, 50).map((p) => similarity(text, p)));
  return top >= 0.6 ? [{ code: "DUPLICATE", detail: `${Math.round(top * 100)}% like an earlier post` }] : [];
}
