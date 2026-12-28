import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { NotMeasured } from "@/components/notices";
import { hookMetrics } from "@/lib/hooks/model";
import type { Arm, EvalResults } from "../../../eval/score";

export const metadata: Metadata = { title: "Results" };

function results(): EvalResults | null {
  try { return JSON.parse(readFileSync(join(process.cwd(), "eval", "results.json"), "utf8")); } catch { return null; }
}
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const of = (n: number | null, total: number) => (n === null ? "does not apply" : total ? `${n} of ${total} (${pct(n / total)})` : "none");

function Rows({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
      <table className="panel w-full text-left">
        <caption className="mb-2 text-left text-muted">{caption}</caption>
        <thead><tr>{head.map((h) => <th key={h} scope="col" className="p-3 font-medium">{h}</th>)}</tr></thead>
        <tbody>{rows.map(([first, ...rest]) => <tr key={first} className="border-t border-line"><th scope="row" className="p-3 font-normal">{first}</th>{rest.map((c, i) => <td key={i} className="p-3 font-code text-sm">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export default function EvalsPage() {
  const m = hookMetrics(), r = results();
  const both = (f: (a: Arm) => string) => (r ? [f(r.arms.baseline), f(r.arms.diffherald)] : []);
  const human = (k: "baseline" | "diffherald") => { const h = r?.human?.[k]; return h ? of(h.supported, h.labelled) : "Not measured yet"; };
  return (
    <div className="space-y-16">
      <h1 className="text-2xl">Measured results</h1>
      <section className="space-y-4">
        <h2 className="text-xl">Do receipts reduce made-up claims?</h2>
        {r ? <>
          <Rows caption={`${r.cases} cases, model ${r.model}, measured on ${r.measuredAt.slice(0, 10)}. ${r.noStory} cases ended with no story.`} head={["Measure", "Simple prompt", "DiffHerald"]} rows={[
            ["Posts written", ...both((a) => String(a.posts))],
            ["Publishable posts with an unsupported number or result word", ...both((a) => of(a.unsupported, a.posts))],
            ["Posts blocked", ...both((a) => of(a.blocked, a.posts))],
            ["Passed on the first try", ...both((a) => of(a.firstTryPass, a.posts))],
            ["Median AI time per case", ...both((a) => (a.medianMs === null ? "none" : `${(a.medianMs / 1000).toFixed(1)} s`))],
            ["Tokens in total", ...both((a) => a.tokens.toLocaleString("en"))],
            ["Labelled as supported by a person", human("baseline"), human("diffherald")],
          ]} />
          <h3 className="text-lg">Known failures</h3>
          {r.failures.length ? <ul className="panel divide-y divide-line">{r.failures.slice(0, 8).map((f, i) => <li key={i} className="max-w-none p-4"><p className="whitespace-pre-wrap break-words">{f.text}</p><p className="mt-1 text-sm text-muted">Case {f.caseId}, {f.arm === "baseline" ? "simple prompt" : "DiffHerald"}. {f.detail}</p></li>)}</ul> : <p>This run recorded no failures.</p>}
        </> : <NotMeasured>We will write posts for 30 cases in two ways, with one simple prompt and with receipts, using the same model. Ten of the cases are traps. A person will then label 40 random posts without knowing which way made them.</NotMeasured>}
      </section>
      <section className="space-y-4">
        <h2 className="text-xl">Hook model</h2>
        {m ? <>
          <Rows caption={`Pick the higher-scoring of two Hacker News titles. Tested on ${m.pairs.test.toLocaleString("en")} pairs from a later month.`} head={["Method", "Accuracy"]} rows={[
            ["Random choice", pct(m.test.random)], ["Shorter title wins", pct(m.test.shorter_title_wins)], ["Style features only", pct(m.test.style_features_only)],
            ["Full model", `${pct(m.test.full_model)} (95% interval ${pct(m.test.full_model_ci95[0])} to ${pct(m.test.full_model_ci95[1])})`],
          ]} />
          <p>Compare the last two rows: what the full model adds comes from words, which mostly means topic.</p>
        </> : <NotMeasured>The model will be compared with a random choice and with &quot;shorter title wins&quot;, on a month it has never seen.</NotMeasured>}
      </section>
      <section className="space-y-3">
        <h2 className="text-xl">Data credits</h2>
        <p>Titles and scores: <a className="link" href="https://huggingface.co/datasets/open-index/hacker-news">open-index/hacker-news</a>, licence ODC-BY.</p>
        <p>Evaluation cases use public commit messages from 20 open source projects. Each case file names its source and licence.</p>
      </section>
    </div>
  );
}
