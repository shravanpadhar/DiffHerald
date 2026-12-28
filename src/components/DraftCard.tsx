"use client";
import { useState } from "react";
import { composerUrl, withLink } from "@/lib/publish/intents";
import type { Claim } from "@/lib/posts/receipts";
import type { DeskDraft } from "@/lib/types";
import { AnnotatedPost } from "./AnnotatedPost";
import { api, type ApiError } from "./client";
import { channelName } from "./labels";
import { ErrorNotice, ProblemList } from "./notices";

const around = (iso: string) => `around ${new Date(iso).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`;

function EditForm({ d, busy, save, cancel }: { d: DeskDraft; busy: boolean; save: (text: string, claims: Claim[]) => void; cancel: () => void }) {
  const [text, setText] = useState(d.text);
  const [claims, setClaims] = useState<Claim[]>(d.claims);
  const set = (i: number, patch: Partial<Claim>) => setClaims(claims.map((c, n) => (n === i ? { ...c, ...patch } : c)));
  const id = (s: string) => `${d.id}-${s}`;
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(text, claims); }} className="space-y-4">
      <div><label htmlFor={id("text")} className="mb-1 block font-medium">Post</label><textarea id={id("text")} rows={8} className="field" value={text} onChange={(e) => setText(e.target.value)} /></div>
      {claims.map((c, i) => (
        <fieldset key={i} className="space-y-2 border-l-2 border-control pl-3">
          <legend className="font-medium">Receipt {i + 1}</legend>
          <label className="block text-sm">Words in the post<input className="field" value={c.span} onChange={(e) => set(i, { span: e.target.value })} /></label>
          <label className="block text-sm">Source<select className="field" value={c.evidenceId} onChange={(e) => set(i, { evidenceId: e.target.value })}>{d.evidence.map((e) => <option key={e.id} value={e.id}>{e.id}: {e.text.slice(0, 60)}</option>)}</select></label>
          <label className="block text-sm">Exact quote from the source<input className="field" value={c.quote} onChange={(e) => set(i, { quote: e.target.value })} /></label>
          <button type="button" className="btn" onClick={() => setClaims(claims.filter((_, n) => n !== i))}>Remove receipt {i + 1}</button>
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" disabled={!d.evidence.length || claims.length >= 20} onClick={() => setClaims([...claims, { span: "", evidenceId: d.evidence[0].id, quote: "" }])}>Add a receipt</button>
        <button className="btn btn-main" disabled={busy}>Save and check again</button>
        <button type="button" className="btn" onClick={cancel}>Cancel</button>
      </div>
    </form>
  );
}

function ScheduleForm({ id, busy, schedule }: { id: string; busy: boolean; schedule: (iso: string) => void }) {
  const [at, setAt] = useState("");
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (at) schedule(new Date(at).toISOString()); }}>
      <label className="text-sm" htmlFor={`${id}-at`}>Publish around<input id={`${id}-at`} type="datetime-local" className="field" value={at} onChange={(e) => setAt(e.target.value)} /></label>
      <button className="btn" disabled={busy || !at}>Schedule</button>
    </form>
  );
}

export function DraftCard({ d, bluesky, reload }: { d: DeskDraft; bluesky: boolean; reload: () => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [note, setNote] = useState("");

  async function act(path: string, method: string, body: object) {
    setBusy(true); setError(null);
    const r = await api(`/api/drafts/${d.id}${path}`, method, { ...body, version: d.version });
    if (r.error) setError(r.error); else setEditing(false);
    // A failed publish can change the state too, so always load the current one.
    await reload();
    setBusy(false);
  }
  const decide = (action: string, extra = {}) => act("/decision", "POST", { action, ...extra });
  const publish = (action: string) => act("/publish", "POST", { action });
  const full = d.channel === "bluesky" ? d.text : withLink(d.text, d.linkUrl, d.channel);
  async function copyAndOpen() {
    if (d.channel === "bluesky") return;
    window.open(composerUrl(full, d.channel), "_blank", "noopener"); // first, or the browser may block the new tab
    try { await navigator.clipboard.writeText(full); setNote("The text is copied. Paste it if the page opens empty."); } catch { setNote("Copying was blocked. Select the text above and copy it."); }
  }
  const unknown = d.publication?.status === "unknown", open = !d.publication;

  return (
    <article className="space-y-4 border-t border-line pt-6">
      <h3 className="text-lg">{channelName[d.channel]} <span className="font-code text-sm font-normal text-muted">{d.repo}</span></h3>
      {d.status !== "published" && <ProblemList problems={d.problems} />}
      {editing ? <EditForm d={d} busy={busy} cancel={() => setEditing(false)} save={(text, claims) => act("", "PATCH", { text, claims })} /> : <AnnotatedPost text={d.text} claims={d.claims} evidence={d.evidence} />}
      {d.status === "scheduled" && d.scheduledFor && open && <p>Goes out {around(d.scheduledFor)}. The free scheduler can be late.</p>}
      {d.publication?.status === "publishing" && <p>Bluesky is being called right now. Reload in a minute.</p>}
      {d.publication?.remoteUrl && <a className="link inline-flex min-h-11 items-center" href={d.publication.remoteUrl} target="_blank" rel="noopener noreferrer">Open the post</a>}
      {unknown && (
        <div className="panel border-bad p-4">
          <p><strong className="text-bad">Check this one yourself.</strong> Bluesky did not confirm the post. Look at your profile, then tell us what you see.</p>
          <div className="mt-3 flex flex-wrap gap-2"><button className="btn" disabled={busy} onClick={() => publish("resolve_posted")}>The post is there</button><button className="btn" disabled={busy} onClick={() => publish("resolve_not_posted")}>It is not there</button></div>
        </div>
      )}
      {!editing && open && !["published", "rejected"].includes(d.status) && (
        <div className="flex flex-wrap items-end gap-2">
          {d.status === "draft" && <button className="btn btn-main" disabled={busy} onClick={() => decide("approve")}>Approve</button>}
          {d.status === "approved" && d.channel === "bluesky" && bluesky && <button className="btn btn-main" disabled={busy} onClick={() => publish("bluesky")}>Publish to Bluesky now</button>}
          {d.status === "approved" && d.channel !== "bluesky" && <><button className="btn btn-main" onClick={copyAndOpen}>Copy and open {channelName[d.channel]}</button><button className="btn" disabled={busy} onClick={() => publish("mark_posted")}>I posted it</button></>}
          <button className="btn" onClick={() => setEditing(true)}>Edit</button>
          <button className="btn" disabled={busy} onClick={() => decide("reject")}>Reject</button>
          {d.channel === "bluesky" && bluesky && d.status !== "blocked" && <ScheduleForm id={d.id} busy={busy} schedule={(scheduledFor) => decide("schedule", { scheduledFor })} />}
        </div>
      )}
      <p aria-live="polite" className="text-sm text-muted">{note}</p>
      {error && <ErrorNotice error={error} />}
    </article>
  );
}
