import "server-only";
import { jwtVerify, SignJWT } from "jose";
import { optionalEnv, requireEnv } from "../env";
import { AppError } from "../errors";

export const COOKIE = "dh_session";
const WEEK = 7 * 86_400;
const key = (secret: string) => new TextEncoder().encode(secret);

export async function sessionCookie(): Promise<string> {
  const token = await new SignJWT({ role: "owner" }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("7d").sign(key(requireEnv("SESSION_SECRET")));
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${WEEK}`;
}
export const clearCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export async function validToken(token: string | undefined): Promise<boolean> {
  const secret = optionalEnv("SESSION_SECRET");
  if (!token || !secret) return false;
  try { return (await jwtVerify(token, key(secret), { algorithms: ["HS256"] })).payload.role === "owner"; } catch { return false; }
}

export function isOwner(req: Request): Promise<boolean> {
  const m = (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return validToken(m?.[1]);
}

export function requireSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;
  let ok = false;
  try { ok = origin !== null && new URL(origin).host === host; } catch { /* a broken header is refused */ }
  if (!ok) throw new AppError("BAD_ORIGIN", "This request came from another site.", 403);
}

export async function requireOwner(req: Request) {
  if (!(await isOwner(req))) throw new AppError("UNAUTHORIZED", "Sign in first.", 401);
  if (req.method !== "GET") requireSameOrigin(req);
}
