import type { Metadata } from "next";
import Link from "next/link";
import { AnnotatedPost } from "@/components/AnnotatedPost";
import { examples } from "@/data/examples";
import { hookMetrics } from "@/lib/hooks/model";

export const metadata: Metadata = { title: "About" };
const flow = ["Read commits, releases and merged pull requests from GitHub", "Remove bots, noise and anything that looks like a secret", "Ask an AI model for a story and three posts, each with quoted sources", "Check every quote, number and result word with plain code", "Let a person approve before anything is published"];

export default function AboutPage() {
  const run = examples[1], post = run.drafts[0], m = hookMetrics();
  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <h1 className="text-2xl">AI writes the post. Code checks the facts.</h1>
        <p className="text-lg">Developers ship work and rarely talk about it. AI writing tools help, but they invent numbers. DiffHerald turns a GitHub repo into posts where each claim shows the commit that proves it.</p>
      </div>
      <section><h2 className="mb-3 text-xl">One example</h2><AnnotatedPost text={post.text} claims={post.claims} evidence={run.evidence} /></section>
      <section>
        <h2 className="mb-3 text-xl">How it works</h2>
        <ol className="panel divide-y divide-line">{flow.map((s, i) => <li key={s} className="grid max-w-none grid-cols-[3rem_1fr]"><span aria-hidden className="border-r border-line p-3 text-center font-code text-sm text-muted">{i + 1}</span><span className="p-3">{s}</span></li>)}</ol>
        <p className="mt-3 text-muted">Built with Next.js, TypeScript and Postgres. Three free AI providers back each other up. The hook model runs as plain TypeScript.</p>
      </section>
      <section>
        <h2 className="mb-3 text-xl">Measured</h2>
        <p>{m ? `The hook model picks the better of two Hacker News titles ${(m.test.full_model * 100).toFixed(1)}% of the time, on ${m.pairs.test.toLocaleString("en")} pairs it had not seen. A random choice gets 50%.` : "Hook model: Not measured yet."}</p>
        <p className="mt-3"><Link href="/evals" className="link">See all results, including failures</Link></p>
      </section>
      <p>Code: <a className="link" href="https://github.com/shravanpadhar/DiffHerald">github.com/shravanpadhar/DiffHerald</a></p>
    </div>
  );
}
