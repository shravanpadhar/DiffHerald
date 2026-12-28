export type ApiError = { code: string; message: string; retryAt?: string };

/** Same error shape for a refused request and a lost connection. */
export async function api<T>(path: string, method = "GET", body?: unknown): Promise<{ data: T; error?: undefined } | { data?: undefined; error: ApiError }> {
  try {
    const res = await fetch(path, { method, cache: "no-store", ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
    const json = await res.json();
    return res.ok ? { data: json as T } : { error: json.error as ApiError };
  } catch { return { error: { code: "OFFLINE", message: "No connection to the server. Check your network and try again." } }; }
}
