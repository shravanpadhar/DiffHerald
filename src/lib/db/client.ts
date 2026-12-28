import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { requireEnv } from "../env";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
let current: Db | undefined;

export function db(): Db {
  current ??= drizzle(neon(requireEnv("DATABASE_URL")), { schema }) as unknown as Db;
  return current;
}

/** Tests use an in-memory Postgres. */
export function setDb(d: Db | undefined) { current = d; }
