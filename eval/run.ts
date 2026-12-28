import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { callAi, clearResting, type AiDeps } from "../src/lib/ai/router";
import { findAngles, repairPosts, writePosts } from "../src/lib/ai/pipeline";
import { BASELINE_SYSTEM, baselineUser } from "../src/lib/ai/prompts";
import { targetsFor } from "../src/lib/ai/providers";
import { BaselineOut } from "../src/lib/ai/schemas";
import { AppError } from "../src/lib/errors";
import type { EvidenceView, TraceRow } from "../src/lib/types";
import { median, unsupported, type Arm, type EvalResults } from "./score";

type Case = { id: string; evidence: EvidenceView[] };
type Out = { text: string; blocked: boolean; firstTry: boolean; problems: string[] };
type Row = { id: string; noStory: boolean; ms: { baseline: number; diffherald: number }; tokens: { baseline: number; diffherald: number }; baseline: string; diffherald: Out[] };

const PARTIAL = "eval/.partial.json", GAP = 35_000;
const limit = Number(process.env.LIMIT ?? 2);
const cases: Case[] = readdirSync("eval/cases").sort().map((f) => JSON.parse(readFileSync(`eval/cases/${f}`, "utf8")));
// Trap cases come last in the folder. Take from both ends, so a small run covers both kinds.
const order = cases.flatMap((_, i) => (i % 3 === 2 ? [cases[cases.length - 1 - (i - 2) / 3]] : [cases[i - Math.floor(i / 3)]])).slice(0, limit);
const done: Row[] = existsSync(PARTIAL) ? JSON.parse(readFileSync(PARTIAL, "utf8")) : [];

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
let trace: TraceRow[] = [], last = 0;
// Groq only, so both arms use the same model.
const deps: AiDeps = {
  only: "groq",
  reserve: async () => { await sleep(Math.max(0, last + GAP - Date.now())); last = Date.now(); return true; },
  log: async (r) => { trace.push(r); if (!r.ok) console.log("  ", r.purpose, r.errorCode); },
};
const spent = () => { const t = trace; trace = []; return { ms: t.reduce((s, r) => s + r.latencyMs, 0), tokens: t.reduce((s, r) => s + (r.inputTokens ?? 0) + (r.outputTokens ?? 0), 0) }; };

async function runCase(c: Case): Promise<Row> {
  const { post } = await callAi({ purpose: "baseline", system: BASELINE_SYSTEM, user: baselineUser(c.evidence), schema: BaselineOut, maxOutput: 1500 }, deps);
  const a = spent();
  const angles = await findAngles(c.evidence, deps);
  let posts: Out[] = [];
  if (angles.length) {
    const used = c.evidence.filter((e) => angles[0].evidenceIds.includes(e.id));
    const first = (await writePosts(c.evidence, angles[0], [], deps)).posts;
    const failed = first.filter((p) => p.problems.length);
    const fixed = failed.length ? await repairPosts(used, failed, deps) : [];
    posts = first.map((p) => {
      const f = fixed.find((x) => x.channel === p.channel) ?? p;
      return { text: f.text, blocked: f.problems.length > 0, firstTry: p.problems.length === 0, problems: f.problems.map((x) => `${x.code}: ${x.detail}`) };
    });
  }
  const b = spent();
  return { id: c.id, noStory: !angles.length, ms: { baseline: a.ms, diffherald: b.ms }, tokens: { baseline: a.tokens, diffherald: b.tokens }, baseline: post, diffherald: posts };
}

let paused = false;
for (const c of order) {
  if (done.some((d) => d.id === c.id)) continue;
  console.log("case", c.id);
  let row: Row | undefined;
  for (let i = 0; i < 3 && !row; i++) {
    try { row = await runCase(c); } catch (e) {
      if (!(e instanceof AppError)) throw e;
      trace = [];
      console.log("  waiting for the rate limit");
      await sleep(70_000); clearResting();
    }
  }
  if (!row) { paused = true; break; }
  done.push(row);
  writeFileSync(PARTIAL, JSON.stringify(done));
}
if (paused) console.log(`Paused after ${done.length} cases. Start the workflow again tomorrow; it continues from here.`);

const evidenceOf = (id: string) => cases.find((c) => c.id === id)!.evidence;
const failures: EvalResults["failures"] = [];
const arm = (name: "baseline" | "diffherald"): Arm => {
  let posts = 0, bad = 0, blocked = 0, first = 0;
  for (const r of done) for (const o of name === "baseline" ? [{ text: r.baseline, blocked: false, firstTry: false, problems: [] }] : r.diffherald) {
    posts++; if (o.firstTry) first++;
    const u = unsupported(o.text, evidenceOf(r.id));
    // A blocked draft is never published, so it counts as blocked and not as unsupported.
    if (o.blocked) { blocked++; failures.push({ caseId: r.id, arm: name, text: o.text, detail: `Blocked. ${o.problems.join("; ")}` }); }
    else if (u.length) { bad++; failures.push({ caseId: r.id, arm: name, text: o.text, detail: `Not in the evidence: ${u.join(", ")}` }); }
  }
  const mine = name === "baseline";
  return { posts, unsupported: bad, blocked: mine ? null : blocked, firstTryPass: mine ? null : first, medianMs: median(done.map((r) => r.ms[name])), tokens: done.reduce((s, r) => s + r.tokens[name], 0) };
};
if (done.length) {
  const results: EvalResults = {
    measuredAt: new Date().toISOString(), model: targetsFor("write")[0].model, cases: done.length, noStory: done.filter((d) => d.noStory).length,
    arms: { baseline: arm("baseline"), diffherald: arm("diffherald") }, failures: failures.slice(0, 20), human: null,
  };
  writeFileSync("eval/results.json", JSON.stringify(results, null, 1) + "\n");

  // 40 random posts for the owner to label. The key file says which arm wrote each one.
  const pool = done.flatMap((r) => [{ arm: "baseline", id: r.id, text: r.baseline }, ...r.diffherald.filter((o) => !o.blocked).map((o) => ({ arm: "diffherald", id: r.id, text: o.text }))])
    .map((p) => ({ p, k: Math.random() })).sort((a, b) => a.k - b.k).slice(0, 40).map(({ p }, i) => ({ n: i + 1, ...p }));
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  writeFileSync("eval/labels.csv", "\ufeff" + ["number,label (write supported or not supported),post,evidence", ...pool.map((p) => [p.n, "", q(p.text), q(evidenceOf(p.id).map((e) => e.text).join("\n---\n"))].join(","))].join("\r\n"));
  writeFileSync("eval/labels-key.json", JSON.stringify(Object.fromEntries(pool.map((p) => [p.n, p.arm]))));
  console.log(JSON.stringify(results.arms, null, 2));
}
