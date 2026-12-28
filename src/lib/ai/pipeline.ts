import { percentile } from "../hooks/model";
import { checkReceipts, type Claim, type Problem } from "../posts/receipts";
import { validatePost } from "../posts/validate";
import { CHANNELS, type Angle, type Channel, type EvidenceView, type Hook } from "../types";
import { ANGLES_SYSTEM, anglesUser, repairUser, unescape, WRITE_SYSTEM, writeUser } from "./prompts";
import { callAi, type AiDeps } from "./router";
import { AnglesOut, RepairOut, WriteOut, type PostOut } from "./schemas";

export type Checked = { channel: Channel; text: string; claims: Claim[]; problems: Problem[] };

const cleanClaims = (claims: Claim[]) => claims.slice(0, 20).map((c) => ({ evidenceId: c.evidenceId, span: unescape(c.span), quote: unescape(c.quote) }));

export function checkPost(text: string, channel: Channel, claims: Claim[], evidence: EvidenceView[]): Problem[] {
  return [...validatePost(text, channel), ...checkReceipts(text, claims, evidence)];
}

const checked = (p: PostOut, evidence: EvidenceView[]): Checked => {
  const text = unescape(p.text).trim(), claims = cleanClaims(p.claims);
  return { channel: p.channel, text, claims, problems: checkPost(text, p.channel, claims, evidence) };
};

export async function findAngles(evidence: EvidenceView[], deps: AiDeps): Promise<Angle[]> {
  const out = await callAi({ purpose: "angles", system: ANGLES_SYSTEM, user: anglesUser(evidence), schema: AnglesOut, maxOutput: 1500 }, deps);
  const known = new Set(evidence.map((e) => e.id));
  return out.angles
    .map((a) => ({ title: a.title.slice(0, 200), why: a.why.slice(0, 400), evidenceIds: [...new Set(a.evidenceIds)].filter((i) => known.has(i)).slice(0, 3) }))
    .filter((a) => a.evidenceIds.length > 0).slice(0, 3);
}

export async function writePosts(evidence: EvidenceView[], angle: Angle, voice: string[], deps: AiDeps): Promise<{ posts: Checked[]; hooks: Hook[] }> {
  const used = evidence.filter((e) => angle.evidenceIds.includes(e.id));
  const out = await callAi({ purpose: "write", system: WRITE_SYSTEM, user: writeUser(used, angle, voice), schema: WriteOut, maxOutput: 2500 }, deps);
  const posts = CHANNELS.flatMap((ch) => { const p = out.posts.find((x) => x.channel === ch); return p ? [checked(p, used)] : []; });
  const hooks = out.hooks.map((h) => ({ text: unescape(h.text).trim(), claims: cleanClaims(h.claims) }))
    .filter((h) => h.text && h.text.length <= 120 && checkReceipts(h.text, h.claims, used).length === 0) // a failed hook is deleted
    .slice(0, 5).map((h) => ({ ...h, percentile: percentile(h.text) }))
    .sort((a, b) => (b.percentile ?? 0) - (a.percentile ?? 0));
  return { posts, hooks };
}

/** One attempt. A post the model does not return keeps its old problems. */
export async function repairPosts(evidence: EvidenceView[], failed: Checked[], deps: AiDeps): Promise<Checked[]> {
  const out = await callAi({
    purpose: "repair", system: WRITE_SYSTEM, schema: RepairOut, maxOutput: 2500,
    user: repairUser(evidence, failed.map(({ channel, text, problems }) => ({ channel, text, problems }))),
  }, deps);
  return failed.map((f) => { const p = out.posts.find((x) => x.channel === f.channel); return p ? checked(p, evidence) : f; });
}
