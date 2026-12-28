export type Evidence = { id: string; text: string };              // commit, release, PR or note
export type Claim = { span: string; evidenceId: string; quote: string };
export type Problem = { code: string; detail: string };

const norm = (s: string) => s.toLowerCase().normalize("NFKC").replace(/\s+/g, " ").trim();
const numbers = (s: string) => (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, ""));
// Words that assert a result. They need support in the cited quote, not just nearby.
const RESULT = /\b(faster|slower|cheaper|users?|customers?|downloads?|production|first|best|fastest|only|doubled|halved|zero|secure|guaranteed?)\b/gi;

export function checkReceipts(post: string, claims: Claim[], evidence: Evidence[]): Problem[] {
  const out: Problem[] = [];
  const byId = new Map(evidence.map((e) => [e.id, e]));
  const p = norm(post);
  const good: Claim[] = [];
  for (const c of claims) {
    const e = byId.get(c.evidenceId);
    if (!e) out.push({ code: "UNKNOWN_EVIDENCE", detail: c.evidenceId });
    else if (norm(c.quote).length < 8 || !norm(e.text).includes(norm(c.quote)))
      out.push({ code: "QUOTE_NOT_FOUND", detail: c.quote });
    else if (!norm(c.span) || !p.includes(norm(c.span)))
      out.push({ code: "SPAN_NOT_IN_POST", detail: c.span });
    else good.push(c);
  }
  if (good.length === 0) out.push({ code: "NO_RECEIPTS", detail: "no valid claim" });

  // Every number and result word must sit inside a span whose own quote supports it.
  let rest = p.replace(/https?:\/\/\S+/g, " ");
  for (const c of good) {
    const q = norm(c.quote), qNums = new Set(numbers(q));
    for (const n of numbers(norm(c.span)))
      if (!qNums.has(n)) out.push({ code: "NUMBER_NOT_IN_QUOTE", detail: n });
    for (const r of norm(c.span).match(RESULT) ?? [])
      if (!q.includes(r)) out.push({ code: "RESULT_NOT_IN_QUOTE", detail: r });
    rest = rest.split(norm(c.span)).join(" ");
  }
  for (const n of numbers(rest)) out.push({ code: "NUMBER_WITHOUT_RECEIPT", detail: n });
  for (const r of rest.match(RESULT) ?? []) out.push({ code: "RESULT_WITHOUT_RECEIPT", detail: r });
  return out;
}
