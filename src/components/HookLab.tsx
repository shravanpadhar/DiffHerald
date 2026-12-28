"use client";
import { useState } from "react";
import { api, type ApiError } from "./client";
import { HookList } from "./HookList";
import { ErrorNotice } from "./notices";

export function HookLab() {
  const [hooks, setHooks] = useState<string[]>(Array(5).fill(""));
  const [results, setResults] = useState<{ text: string; percentile: number }[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const filled = hooks.map((h) => h.trim()).filter(Boolean);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const r = await api<{ results: { text: string; percentile: number }[] }>("/api/hooks/score", "POST", { hooks: filled });
    if (r.error) setError(r.error); else setResults(r.data.results);
    setBusy(false);
  }
  return (
    <div className="grid items-start gap-10 md:grid-cols-2">
      <form onSubmit={submit} className="space-y-4">
        {hooks.map((h, i) => (
          <div key={i}>
            <label htmlFor={`hook-${i}`} className="mb-1 block font-medium">Opening {i + 1}</label>
            <input id={`hook-${i}`} className="field" maxLength={300} value={h} onChange={(e) => setHooks(hooks.map((x, n) => (n === i ? e.target.value : x)))} />
          </div>
        ))}
        <button className="btn btn-main" disabled={busy || !filled.length}>Compare openings</button>
        {error && <ErrorNotice error={error} />}
      </form>
      <section aria-live="polite">
        <h2 className="mb-3 text-xl">Ranked results</h2>
        {results ? <HookList hooks={results} /> : <p className="text-muted">Write at least one opening, then compare.</p>}
      </section>
    </div>
  );
}
