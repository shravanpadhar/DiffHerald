import { AppError, readJson, route } from "@/lib/errors";
import { requireEnv } from "@/lib/env";
import { sameSecret } from "@/lib/auth/bearer";
import { requireSameOrigin, sessionCookie } from "@/lib/auth/session";
import { enforce, visitorKey } from "@/lib/runs/limits";

export const POST = route(async (req: Request) => {
  requireSameOrigin(req);
  await enforce(`login:${visitorKey(req)}`, 5, 15 * 60_000, "Too many tries. Wait a few minutes.");
  const body = (await readJson(req, 2000)) as { secret?: unknown } | null;
  if (typeof body?.secret !== "string" || !sameSecret(body.secret, requireEnv("OWNER_SECRET"))) throw new AppError("WRONG_SECRET", "That secret is not right.", 401);
  return Response.json({ ok: true }, { headers: { "Set-Cookie": await sessionCookie() } });
});
