export class AppError extends Error {
  constructor(public code: string, message: string, public status = 400, public retryAt?: string) {
    super(message);
  }
}

export function errorResponse(e: unknown): Response {
  if (e instanceof AppError)
    return Response.json({ error: { code: e.code, message: e.message, ...(e.retryAt ? { retryAt: e.retryAt } : {}) } }, { status: e.status });
  // Log the error type only: messages from drivers can contain connection details.
  console.error("unhandled", e instanceof Error ? e.name : typeof e);
  return Response.json({ error: { code: "INTERNAL", message: "Something went wrong on our side. Try again." } }, { status: 500 });
}

/** Wraps a route handler so that every error has the same shape. */
export function route<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try { return await fn(...args); } catch (e) { return errorResponse(e); }
  };
}

export async function readJson(req: Request, maxBytes = 50_000): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new AppError("TOO_LARGE", "The request is too large.", 413);
  try { return JSON.parse(text); } catch { throw new AppError("BAD_REQUEST", "Send valid JSON."); }
}
