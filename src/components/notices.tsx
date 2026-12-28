import Link from "next/link";
import type { Problem } from "@/lib/posts/receipts";
import type { ApiError } from "./client";
import { explain } from "./labels";

export function ErrorNotice({ error, id }: { error: ApiError; id?: string }) {
  return (
    <div id={id} role="alert" className="panel border-bad p-4">
      <p><strong className="text-bad">Problem: </strong>{error.message}</p>
      {["DAILY_LIMIT", "AI_BUSY"].includes(error.code) && <Link href="/runs/example-tokenlens" className="btn mt-3">Open an example</Link>}
    </div>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return <div className="panel p-6 text-muted">{children}</div>;
}

export function NotMeasured({ children }: { children: React.ReactNode }) {
  return <div className="panel p-4"><p><strong>Not measured yet.</strong> <span className="text-muted">{children}</span></p></div>;
}

export function StatusLabel({ tone, children }: { tone: "good" | "bad" | "plain"; children: React.ReactNode }) {
  const icon = { good: "✓", bad: "✕", plain: "•" }[tone];
  return <span className={`inline-flex items-center gap-1 text-sm font-medium ${{ good: "text-good", bad: "text-bad", plain: "text-muted" }[tone]}`}><span aria-hidden>{icon}</span>{children}</span>;
}

export function ProblemList({ problems }: { problems: Problem[] }) {
  if (!problems.length) return <StatusLabel tone="good">Every number and result word has a receipt</StatusLabel>;
  return (
    <div>
      <StatusLabel tone="bad">We blocked this draft. It cannot be published.</StatusLabel>
      <ul className="mt-2 space-y-1">{problems.map((p, i) => <li key={i}>{explain(p)}</li>)}</ul>
    </div>
  );
}
