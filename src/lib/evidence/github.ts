import { z } from "zod";
import { optionalEnv } from "../env";
import { AppError } from "../errors";
import type { RawItem } from "./filter";

const REPO = /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/;
const API = "https://api.github.com";

/** Accepts owner/name or a github.com URL. Everything else is refused. */
export function parseRepo(input: unknown): string {
  const s = typeof input === "string" ? input.trim() : "";
  const m = s.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#\s]+\/[^/?#\s]+?)(?:\.git)?(?:[/?#].*)?$/i);
  const repo = m ? m[1] : s;
  if (!REPO.test(repo) || /^\.{1,2}$/.test(repo.split("/")[1])) throw new AppError("BAD_REPO", "Use the form owner/name, for example vercel/next.js.");
  return repo;
}

async function get(path: string): Promise<{ status: number; body: unknown }> {
  const token = optionalEnv("GH_READ_TOKEN");
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "diffherald", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      signal: AbortSignal.timeout(15_000), cache: "no-store",
    });
  } catch { throw new AppError("GITHUB_DOWN", "GitHub did not answer. Try again in a minute.", 502); }
  if (res.status === 404) throw new AppError("REPO_NOT_FOUND", "Repo not found, or it is private.", 404);
  if (res.status === 403 || res.status === 429) {
    const reset = Number(res.headers.get("x-ratelimit-reset"));
    const retryAt = reset ? new Date(reset * 1000).toISOString() : undefined;
    throw new AppError("GITHUB_LIMIT", retryAt ? `GitHub's request limit is used up until ${retryAt.slice(11, 16)} UTC.` : "GitHub's request limit is used up. Try again later.", 429, retryAt);
  }
  if (res.status === 409) return { status: 409, body: [] }; // empty repository
  if (!res.ok) throw new AppError("GITHUB_DOWN", "GitHub returned an error. Try again in a minute.", 502);
  return { status: res.status, body: await res.json() };
}

const user = z.object({ login: z.string(), type: z.string().optional() }).nullish();
const Repo = z.object({ full_name: z.string(), private: z.boolean(), default_branch: z.string() });
const Commits = z.array(z.object({
  sha: z.string(), html_url: z.string(), author: user, parents: z.array(z.unknown()).default([]),
  commit: z.object({ message: z.string(), author: z.object({ name: z.string().nullish(), date: z.string() }) }),
}));
const Releases = z.array(z.object({
  id: z.number(), html_url: z.string(), tag_name: z.string(), name: z.string().nullish(), body: z.string().nullish(),
  draft: z.boolean(), published_at: z.string().nullish(), author: user,
}));
const Pulls = z.array(z.object({
  number: z.number(), html_url: z.string(), title: z.string(), body: z.string().nullish(), merged_at: z.string().nullish(), user, base: z.object({ ref: z.string() }),
}));

const bot = (u: { login: string; type?: string } | null | undefined) => u?.type === "Bot";

export async function collect(fullName: string, now = Date.now()): Promise<{ fullName: string; items: RawItem[] }> {
  const repo = Repo.parse((await get(`/repos/${fullName}`)).body);
  if (repo.private) throw new AppError("REPO_NOT_FOUND", "Repo not found, or it is private.", 404);
  const since = new Date(now - 30 * 86_400_000).toISOString();
  const base = `/repos/${fullName}`, branch = encodeURIComponent(repo.default_branch);
  const [c, r, p] = await Promise.all([
    get(`${base}/commits?sha=${branch}&per_page=50&since=${since}`),
    get(`${base}/releases?per_page=3`),
    get(`${base}/pulls?state=closed&base=${branch}&sort=updated&direction=desc&per_page=20`),
  ]);
  const items: RawItem[] = [
    ...Commits.parse(c.body).map((x): RawItem => ({
      kind: "commit", externalId: x.sha, url: x.html_url, text: x.commit.message, happenedAt: x.commit.author.date,
      author: x.author?.login ?? x.commit.author.name ?? "", isBot: bot(x.author), parents: x.parents.length,
    })),
    ...Releases.parse(r.body).filter((x) => !x.draft && x.published_at).map((x): RawItem => ({
      kind: "release", externalId: String(x.id), url: x.html_url, text: `Release ${x.name || x.tag_name}\n${x.body ?? ""}`, happenedAt: x.published_at!,
      author: "", isBot: false, parents: 0, // release bots publish real releases, so the author does not matter
    })),
    ...Pulls.parse(p.body).filter((x) => x.merged_at).map((x): RawItem => ({
      kind: "pr", externalId: String(x.number), url: x.html_url, text: `${x.title}\n${(x.body ?? "").replace(/<!--[\s\S]*?-->/g, "")}`.trim(), happenedAt: x.merged_at!,
      author: x.user?.login ?? "", isBot: bot(x.user), parents: 0,
    })),
  ];
  return { fullName: repo.full_name, items };
}
