import { createHmac } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "../db/client";
import { counters } from "../db/schema";
import { requireEnv } from "../env";
import { AppError } from "../errors";
import type { RunSource } from "../types";

const DAY = 86_400_000;

/** One SQL statement, so parallel requests cannot pass the limit together. */
export async function takeSlot(key: string, limit: number, windowMs = DAY, now = Date.now()): Promise<boolean> {
  if (limit < 1) return false;
  const windowStart = new Date(Math.floor(now / windowMs) * windowMs);
  const rows = await db().insert(counters).values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: [counters.key, counters.windowStart],
      set: { count: sql`${counters.count} + 1` },
      setWhere: sql`${counters.count} < ${limit}`,
    }).returning({ count: counters.count });
  return rows.length > 0;
}

export const windowEnd = (windowMs = DAY, now = Date.now()) => new Date((Math.floor(now / windowMs) + 1) * windowMs).toISOString();

/** Vercel sets these headers itself, so a visitor cannot choose the value there. */
export function visitorKey(req: Request): string {
  const ip = (req.headers.get("x-vercel-forwarded-for") ?? req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  return createHmac("sha256", requireEnv("IP_HASH_SALT")).update(ip).digest("base64url").slice(0, 22);
}

export async function enforce(key: string, limit: number, windowMs: number, message: string) {
  if (!(await takeSlot(key, limit, windowMs))) throw new AppError("RATE_LIMITED", message, 429, windowEnd(windowMs));
}

export async function reserveRun(source: RunSource, visitor?: string) {
  const full = () => new AppError("DAILY_LIMIT", "Live runs are used up for today. Open a saved example instead.", 429, windowEnd());
  if (source === "demo") {
    if (!(await takeSlot(`demo:${visitor}`, 3))) throw full();
    if (!(await takeSlot("demo:all", 20))) throw full();
  } else if (source === "cron") {
    if (!(await takeSlot("cron:runs", 3))) throw full();
  } else if (!(await takeSlot("owner:runs", 15))) throw full();
}
