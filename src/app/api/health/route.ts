import { count } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { runs } from "@/lib/db/schema";
import { hookModel } from "@/lib/hooks/model";

export const dynamic = "force-dynamic";

export async function GET() {
  let database = "ok";
  try { await db().select({ n: count() }).from(runs); } catch { database = "unavailable"; }
  return Response.json({ app: "ok", database, hookModel: hookModel() ? "ok" : "not trained yet" }, { status: database === "ok" ? 200 : 503 });
}
