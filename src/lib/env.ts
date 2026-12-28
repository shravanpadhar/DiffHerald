import "server-only";
import { z } from "zod";
import { AppError } from "./errors";

const secret = z.string().min(32);
const schema = {
  DATABASE_URL: z.string().min(1),
  GROQ_API_KEY: z.string().min(1),
  GEMINI_API_KEY: z.string().min(1),
  OPENROUTER_API_KEY: z.string().min(1),
  GH_READ_TOKEN: z.string().min(1),
  OWNER_SECRET: secret,
  SESSION_SECRET: secret,
  CRON_SECRET: secret,
  MCP_TOKEN: secret,
  IP_HASH_SALT: secret,
  BLUESKY_HANDLE: z.string().min(3),
  BLUESKY_APP_PASSWORD: z.string().min(1),
} as const;
export type EnvName = keyof typeof schema;

/** Read at request time, so a build works without any secret. */
export function optionalEnv(name: EnvName): string | undefined {
  const r = schema[name].safeParse(process.env[name]?.trim());
  return r.success ? r.data : undefined;
}

/** Names the missing variable. Never prints a value. */
export function requireEnv(name: EnvName): string {
  const v = optionalEnv(name);
  if (!v) {
    console.error(`Environment variable ${name} is missing or invalid`);
    throw new AppError("NOT_CONFIGURED", `This site is not fully set up yet: ${name} is missing or invalid.`, 503);
  }
  return v;
}

export const blueskyConfigured = () => Boolean(optionalEnv("BLUESKY_HANDLE") && optionalEnv("BLUESKY_APP_PASSWORD"));
