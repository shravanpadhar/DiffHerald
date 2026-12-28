import { ImageResponse } from "next/og";
import { examples } from "@/data/examples";
import { isOwner } from "@/lib/auth/session";
import { getDraft, toEvidence } from "@/lib/db/queries";
import { AppError, route } from "@/lib/errors";
import type { DraftView, EvidenceView } from "@/lib/types";

async function find(req: Request, id: string): Promise<{ draft: DraftView; evidence: EvidenceView[]; repo: string }> {
  for (const e of examples) { const draft = e.drafts.find((d) => d.id === id); if (draft) return { draft, evidence: e.evidence, repo: e.repo }; }
  const { draft, run, evidence } = await getDraft(id);
  if (!run.public && !(await isOwner(req))) throw new AppError("NOT_FOUND", "Draft not found.", 404);
  return { draft, evidence: evidence.map(toEvidence), repo: run.repoFullName };
}

export const GET = route(async (req: Request, { params }: { params: Promise<{ draftId: string }> }) => {
  const { draft, evidence, repo } = await find(req, (await params).draftId);
  const claim = draft.claims[0], source = evidence.find((e) => e.id === claim?.evidenceId);
  if (draft.problems.length || !claim || !source) throw new AppError("BLOCKED", "A blocked draft has no card.", 409);
  const line = draft.text.split("\n")[0], short = (s: string, n: number) => ([...s].length > n ? `${[...s].slice(0, n - 1).join("")}…` : s);
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", background: "#EEF1F4", color: "#17182B" }}>
      <div style={{ width: 110, display: "flex", justifyContent: "center", paddingTop: 84, borderRight: "2px solid #D5DAE2", fontSize: 36, color: "#2438C9" }}>1</div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "72px 72px 56px 56px" }}>
        <div style={{ display: "flex", fontSize: line.length > 110 ? 44 : 56, lineHeight: 1.2 }}>{short(line, 190)}</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", background: "#FFD24A", padding: "14px 18px", fontSize: 28 }}>{short(claim.quote.replace(/\s+/g, " "), 130)}</div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 24, fontSize: 24, color: "#525670" }}>
            <div style={{ display: "flex" }}>{`${short(repo, 50)}, ${source.kind} ${source.externalId.slice(0, 7)}`}</div><div style={{ display: "flex" }}>DiffHerald</div>
          </div>
        </div>
      </div>
    </div>,
    { width: 1200, height: 630, headers: { "Cache-Control": "private, max-age=300" } },
  );
});
