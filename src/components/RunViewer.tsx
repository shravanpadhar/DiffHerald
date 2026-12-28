"use client";
import { useEffect, useState } from "react";
import { isFinal, type Channel, type RunState, type RunView } from "@/lib/types";
import { AnnotatedPost } from "./AnnotatedPost";
import { ChannelTabs } from "./ChannelTabs";
import { api, type ApiError } from "./client";
import { HookList } from "./HookList";
import { failText } from "./labels";
import { ErrorNotice, ProblemList } from "./notices";
import { TraceTable } from "./TraceTable";

const STEPS: { label: string; state: RunState }[] = [
  { label: "Reading commits", state: "created" }, { label: "Finding a story", state: "collected" }, { label: "Writing", state: "angled" }, { label: "Checking receipts", state: "drafted" },
];

function RunProgress({ state, slow }: { state: RunState; slow: boolean }) {
  const now = state === "checked" ? 3 : STEPS.findIndex((s) => s.state === state);
  return (
    <div className="panel p-6">
      <ol className="space-y-2">
        {STEPS.map((s, i) => <li key={s.state} aria-current={i === now ? "step" : undefined} className={i === now ? "font-medium" : "text-muted"}><span aria-hidden className="mr-2 inline-block w-4 font-code">{i < now ? "✓" : i === now ? "›" : ""}</span>{s.label}{i < now && <span className="sr-only">, finished</span>}</li>)}
      </ol>
      <p aria-live="polite" className="mt-4 text-muted">{slow ? "Still writing. Free AI servers can be slow." : `${STEPS[now]?.label ?? "Working"}…`}</p>
    </div>
  );
}

export function RunViewer({ initial }: { initial: RunView }) {
  const [run, setRun] = useState(initial);
  const [error, setError] = useState<ApiError | null>(null);
  const [slowState, setSlowState] = useState<RunState | null>(null);
  const [picked, setPicked] = useState<Channel>("x");
  const { id, state } = run;

  useEffect(() => {
    if (isFinal(initial.state)) return;
    let stop = false;
    (async () => {
      while (!stop) {
        const s = await api<{ state: RunState; busy: boolean }>(`/api/runs/${id}/step`, "POST", {});
        if (stop) return;
        if (s.error) { setError(s.error); return; }
        const r = await api<RunView>(`/api/runs/${id}`);
        if (stop) return;
        if (r.error) { setError(r.error); return; }
        setRun(r.data);
        if (isFinal(r.data.state)) return;
        if (s.data.busy) await new Promise((ok) => setTimeout(ok, 2500));
      }
    })();
    return () => { stop = true; };
  }, [id, initial.state]);

  useEffect(() => {
    if (isFinal(state)) return;
    const t = setTimeout(() => setSlowState(state), 20_000);
    return () => clearTimeout(t);
  }, [state]);

  if (error) return <ErrorNotice error={error} />;
  if (!isFinal(state)) return <RunProgress state={state} slow={slowState === state} />;
  if (state === "failed") return <ErrorNotice error={{ code: run.errorCode ?? "", message: failText[run.errorCode ?? ""] ?? "This run stopped because of an error on our side. Start it again." }} />;

  const sources = (
    <section>
      <h2 className="mb-3 text-xl">What we read</h2>
      <ul className="panel divide-y divide-line">
        {run.evidence.map((e) => (
          <li key={e.id} className="max-w-none p-4">
            <p className="whitespace-pre-wrap break-words">{e.text}</p>
            <a href={e.url} target="_blank" rel="noopener noreferrer" className="link inline-flex min-h-11 items-center font-code text-sm">{e.kind} {e.kind === "commit" ? e.externalId.slice(0, 7) : e.externalId}</a>
          </li>
        ))}
      </ul>
    </section>
  );

  if (state === "no_story") return (
    <div className="space-y-10">
      <div className="panel p-6">
        <h2 className="text-xl">Nothing here needs a post yet.</h2>
        <p className="mt-2 text-muted">{run.skippedCount > 0 ? `We found ${run.skippedCount} small maintenance ${run.skippedCount === 1 ? "commit" : "commits"} from the last 30 days.` : run.evidence.length ? "We read the recent work and found no clear story." : "We found no commits from the last 30 days."}</p>
      </div>
      {run.evidence.length > 0 && sources}
    </div>
  );

  const draft = run.drafts.find((d) => d.channel === picked) ?? run.drafts[0];
  if (!draft) return <ErrorNotice error={{ code: "EMPTY", message: "This run has no drafts." }} />;
  return (
    <div className="space-y-10">
      {run.provenance && <p className="border-l-2 border-control pl-3 text-muted"><strong className="text-ink">Saved example.</strong> {run.provenance}</p>}
      <section>
        <h2 className="sr-only">Posts</h2>
        <ChannelTabs channels={run.drafts.map((d) => d.channel)} value={draft.channel} onChange={setPicked} />
        <div id="channel-panel" role="tabpanel" aria-labelledby={`tab-${draft.channel}`} className="space-y-4 pt-4">
          <ProblemList problems={draft.problems} />
          <AnnotatedPost key={draft.id} text={draft.text} claims={draft.claims} evidence={run.evidence} />
          {draft.problems.length === 0 && <a className="link inline-flex min-h-11 items-center" href={`/card/${draft.id}`} target="_blank">Open the release card image</a>}
        </div>
      </section>
      <section>
        <h2 className="mb-3 text-xl">Other openings for this story</h2>
        <HookList hooks={draft.hooks} />
        <p className="mt-2 text-sm text-muted">The signal reflects topic and wording on Hacker News, not reach on X. Use it only to compare openings for the same story.</p>
      </section>
      {sources}
      <section>
        <h2 className="mb-3 text-xl">Trace</h2>
        {run.trace.length ? <TraceTable trace={run.trace} /> : <p className="text-muted">Not measured. No AI call was recorded for this page.</p>}
      </section>
    </div>
  );
}
