"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, type ApiError } from "./client";
import { ErrorNotice } from "./notices";

export function RepoForm({ owner = false }: { owner?: boolean }) {
  const router = useRouter();
  const [repo, setRepo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const r = await api<{ id: string }>("/api/runs", "POST", owner ? { repo, owner } : { repo });
    if (r.error) { setError(r.error); setBusy(false); } else router.push(`/runs/${r.data.id}`);
  }
  return (
    <form onSubmit={submit} className="max-w-xl space-y-3" noValidate>
      <label htmlFor="repo" className="block font-medium">Public GitHub repo</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="repo" className="field font-code" placeholder="owner/name" value={repo} onChange={(e) => setRepo(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false}
          aria-describedby={error ? "repo-error" : undefined} aria-invalid={error?.code === "BAD_REPO" || undefined} />
        <button className="btn btn-main shrink-0" disabled={busy}>{busy ? "Starting…" : "Write posts"}</button>
      </div>
      {error && <ErrorNotice error={error} id="repo-error" />}
    </form>
  );
}
