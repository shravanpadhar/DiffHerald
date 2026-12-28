export type HookModel = {
  version: number; buckets: number; dense_names: string[];
  dense: number[]; hashed: Record<string, number>; percentiles: number[];
};

const HYPE = new Set(["revolutionary", "excited", "thrilled", "amazing", "incredible", "ultimate",
  "game", "changer", "insane", "unleash", "seamless", "supercharge"]);
const FIRST = new Set(["i", "my", "we", "our"]);
const SECOND = new Set(["you", "your"]);
const NEG = new Set(["not", "no", "never", "without", "stop", "don", "isn", "won"]);

export const tokens = (t: string): string[] => t.toLowerCase().match(/[a-z0-9]+/g) ?? [];

function fnv1a(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h >>> 0;
}

function dense(t: string): number[] {
  const w = tokens(t), n = w.length, b = (x: boolean) => (x ? 1 : 0);
  const codePoints = [...t].length; // Python len() counts code points, not UTF-16 units
  return [
    Math.min(n, 30) / 10, Math.min(codePoints, 280) / 100, b(/[0-9]/.test(t)), b(/^[0-9]/.test(t)),
    b(t.includes("?")), b(t.includes(":")), b(n > 0 && (w[0] === "how" || w[0] === "why")),
    b(w.some((x) => FIRST.has(x))), b(w.some((x) => SECOND.has(x))), b(w.some((x) => NEG.has(x))),
    b(w.some((x) => HYPE.has(x))), n ? w.join("").length / n / 5 : 0,
    b(t.includes(",")), b(t.includes('"') || t.includes("\u201c")),
  ];
}

export function hookScore(text: string, m: HookModel): { raw: number; percentile: number } {
  const w = tokens(text);
  const grams = [...w, ...w.slice(1).map((x, i) => `${w[i]} ${x}`)];
  const ids = new Set(grams.map((g) => fnv1a(g) % m.buckets));
  let raw = dense(text).reduce((s, x, i) => s + x * m.dense[i], 0);
  for (const id of ids) raw += m.hashed[String(id)] ?? 0;
  const above = m.percentiles.findIndex((p) => p > raw);
  return { raw, percentile: above === -1 ? 100 : Math.max(0, above - 1) };
}
