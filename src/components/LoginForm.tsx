"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, type ApiError } from "./client";
import { ErrorNotice } from "./notices";

export function LoginForm() {
  const router = useRouter();
  const [secret, setSecret] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const r = await api("/api/auth/login", "POST", { secret });
    if (r.error) { setError(r.error); setBusy(false); } else { router.push("/desk"); router.refresh(); }
  }
  return (
    <form onSubmit={submit} className="max-w-sm space-y-3">
      <label htmlFor="secret" className="block font-medium">Owner secret</label>
      <input id="secret" type="password" autoComplete="current-password" className="field" value={secret} onChange={(e) => setSecret(e.target.value)} aria-describedby={error ? "login-error" : undefined} />
      <button className="btn btn-main" disabled={busy || !secret}>Sign in</button>
      {error && <ErrorNotice error={error} id="login-error" />}
    </form>
  );
}
