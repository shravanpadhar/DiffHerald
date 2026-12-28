import { createHash, timingSafeEqual } from "node:crypto";
import { requireEnv, type EnvName } from "../env";
import { AppError } from "../errors";

const digest = (s: string) => createHash("sha256").update(s).digest();
export const sameSecret = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

export function requireBearer(req: Request, name: Extract<EnvName, "CRON_SECRET" | "MCP_TOKEN">) {
  const got = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!sameSecret(got, requireEnv(name))) throw new AppError("UNAUTHORIZED", "A valid token is needed.", 401);
}
