import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { RunViewer } from "@/components/RunViewer";
import { findExample } from "@/data/examples";
import { COOKIE, validToken } from "@/lib/auth/session";
import { getRun, runView } from "@/lib/db/queries";
import { AppError } from "@/lib/errors";
import { percentile } from "@/lib/hooks/model";
import type { RunView } from "@/lib/types";

export const metadata: Metadata = { title: "Run", robots: { index: false } };

async function load(id: string): Promise<RunView> {
  const example = findExample(id);
  if (example) return { ...example, drafts: example.drafts.map((d) => ({ ...d, hooks: d.hooks.map((h) => ({ ...h, percentile: percentile(h.text) })) })) };
  try {
    const run = await getRun(id);
    if (!run.public && !(await validToken((await cookies()).get(COOKIE)?.value))) notFound();
    return await runView(run);
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  }
}

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const run = await load((await params).id);
  return <div className="space-y-6"><h1 className="break-words text-2xl">{run.repo}</h1><RunViewer initial={run} /></div>;
}
