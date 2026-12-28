"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { DeskDraft, DraftStatus } from "@/lib/types";
import { api, type ApiError } from "./client";
import { DraftCard } from "./DraftCard";
import { EmptyState, ErrorNotice } from "./notices";
import { RepoForm } from "./RepoForm";

type Data = { drafts: DeskDraft[]; voice: string[]; repos: string[]; bluesky: boolean };
const GROUPS: [DraftStatus, string][] = [["draft", "To review"], ["approved", "Approved"], ["scheduled", "Scheduled"], ["published", "Published"], ["blocked", "Blocked"]];

function Setting({ label, help, initial, save }: { label: string; help: string; initial: string; save: (v: string) => Promise<ApiError | undefined> }) {
  const [value, setValue] = useState(initial);
  const [note, setNote] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const id = label.toLowerCase().replace(/\W+/g, "-");
  return (
    <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); setNote(""); const err = await save(value); setError(err ?? null); if (!err) setNote("Saved"); }}>
      <label htmlFor={id} className="block font-medium">{label}</label>
      <p id={`${id}-help`} className="text-sm text-muted">{help}</p>
      <textarea id={id} aria-describedby={`${id}-help`} rows={5} className="field" value={value} onChange={(e) => setValue(e.target.value)} />
      <button className="btn">Save</button> <span role="status" className="text-sm text-good">{note}</span>
      {error && <ErrorNotice error={error} />}
    </form>
  );
}

export function Desk() {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [tab, setTab] = useState<DraftStatus>("draft");
  const load = useCallback(async () => {
    const r = await api<Data>("/api/desk");
    if (r.error?.code === "UNAUTHORIZED") router.push("/desk/login");
    if (r.error) setError(r.error); else { setError(null); setData(r.data); }
  }, [router]);
  useEffect(() => {
    let live = true;
    api<Data>("/api/desk").then((r) => { if (live) { if (r.error) setError(r.error); else setData(r.data); } });
    return () => { live = false; };
  }, []);

  if (!data) return <div className="space-y-6"><h1 className="text-2xl">Owner desk</h1>{error ? <ErrorNotice error={error} /> : <p aria-live="polite">Loading drafts…</p>}</div>;
  const shown = data.drafts.filter((d) => d.status === tab);
  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl">Owner desk</h1>
        <button className="btn" onClick={async () => { await api("/api/auth/logout", "POST", {}); router.push("/"); router.refresh(); }}>Sign out</button>
      </div>
      <RepoForm owner />
      {error && <ErrorNotice error={error} />}
      <section className="space-y-6">
        <h2 className="sr-only">Drafts</h2>
        <div role="group" aria-label="Filter by status" className="flex overflow-x-auto border-b border-line">
          {GROUPS.map(([s, name]) => <button key={s} aria-pressed={s === tab} onClick={() => setTab(s)} className={`min-h-11 shrink-0 border-b-2 px-4 ${s === tab ? "border-accent font-medium" : "border-transparent text-muted"}`}>{name} ({data.drafts.filter((d) => d.status === s).length})</button>)}
        </div>
        {shown.length ? shown.map((d) => <DraftCard key={d.id} d={d} bluesky={data.bluesky} reload={load} />) : <EmptyState>{tab === "draft" ? "No drafts to review. Add a repo or start a run." : "Nothing here."}</EmptyState>}
      </section>
      <section className="space-y-6">
        <h2 className="text-xl">Settings</h2>
        <div className="grid gap-10 md:grid-cols-2">
          <Setting label="Repos for the daily planner" help="One owner/name on each line. Three are planned each day, oldest first." initial={data.repos.join("\n")}
            save={async (v) => (await api("/api/repos", "PUT", { repos: v.split("\n").map((s) => s.trim()).filter(Boolean) })).error} />
          <Setting label="Your voice" help="Up to five of your own posts, with a line of three dashes (---) between them. Used for tone, never for facts." initial={data.voice.join("\n---\n")}
            save={async (v) => (await api("/api/voice", "PUT", { samples: v.split(/^---$/m).map((s) => s.trim()).filter(Boolean) })).error} />
        </div>
      </section>
    </div>
  );
}
