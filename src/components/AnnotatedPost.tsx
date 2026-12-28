"use client";
import { useEffect, useRef, useState } from "react";
import { annotate } from "@/lib/posts/annotate";
import type { Claim } from "@/lib/posts/receipts";
import type { EvidenceView } from "@/lib/types";

const shortId = (e: EvidenceView) => (e.kind === "commit" ? e.externalId.slice(0, 7) : e.kind === "pr" ? `#${e.externalId}` : e.text.split("\n")[0].replace(/^Release /, "").slice(0, 30));
const kindName = { commit: "commit", pr: "pull request", release: "release", note: "note" };

function ReceiptPanel({ claim, source, number }: { claim: Claim; source: EvidenceView | undefined; number: number }) {
  if (!source) return <p>This receipt points to a source that does not exist.</p>;
  const at = source.text.replace(/\s/g, " ").toLowerCase().indexOf(claim.quote.replace(/\s/g, " ").toLowerCase());
  return (
    <div className="space-y-3">
      <h3 className="text-lg">Receipt {number}</h3>
      <p className="font-code text-sm">{kindName[source.kind]} {shortId(source)}, {source.happenedAt.slice(0, 10)}</p>
      <blockquote className="whitespace-pre-wrap break-words border-l-2 border-control pl-3 text-sm">
        {at < 0 ? source.text : <>{source.text.slice(0, at)}<mark className="bg-receipt text-[#17182b]">{source.text.slice(at, at + claim.quote.length)}</mark>{source.text.slice(at + claim.quote.length)}</>}
      </blockquote>
      {source.url && <a href={source.url} target="_blank" rel="noopener noreferrer" className="link inline-flex min-h-11 items-center">Open this {kindName[source.kind]} on GitHub</a>}
    </div>
  );
}

export function AnnotatedPost({ text, claims, evidence }: { text: string; claims: Claim[]; evidence: EvidenceView[] }) {
  const [active, setActive] = useState<number | null>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const source = (i: number) => evidence.find((e) => e.id === claims[i].evidenceId);

  const open = (i: number) => {
    setActive(i);
    // A modal dialog traps focus, closes with Escape and gives focus back.
    if (window.matchMedia("(max-width: 767px)").matches) sheet.current?.showModal();
  };
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 768px)");
    const close = () => { if (wide.matches) sheet.current?.close(); };
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);

  const label = (i: number) => { const s = source(i); return `Receipt ${i + 1}${s ? `, ${kindName[s.kind]} ${shortId(s)}` : ""}`; };
  const panel = active !== null && claims[active] ? <ReceiptPanel claim={claims[active]} source={source(active)} number={active + 1} /> : null;

  return (
    <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="panel overflow-hidden py-3">
        {annotate(text, claims).map((line, n) => (
          <div key={n} className="grid grid-cols-[3.25rem_minmax(0,1fr)]">
            <div className="flex flex-col items-center border-r border-line font-code text-sm">
              {line.receipts.map((r) => (
                <button key={r} type="button" onClick={() => open(r)} aria-label={label(r)} aria-pressed={active === r}
                  className={`flex size-11 items-center justify-center rounded-control ${active === r ? "bg-receipt text-[#17182b]" : "text-accent underline underline-offset-4"}`}>{r + 1}</button>
              ))}
            </div>
            <p className="min-h-6 max-w-none whitespace-pre-wrap break-words px-4 py-2 text-lg">
              {line.pieces.map((p, i) => p.receipt === null ? <span key={i}>{p.text}</span> : (
                // The numbered button in the gutter does the same for keyboard and screen readers.
                <mark key={i} className="receipt-mark" data-active={active === p.receipt} onClick={() => open(p.receipt!)}>{p.text}</mark>
              ))}
            </p>
          </div>
        ))}
      </div>
      <aside aria-live="polite" className="panel hidden p-4 md:block">
        {panel ?? <p className="text-muted">Select a number or a highlight to see the commit behind it.</p>}
      </aside>
      <dialog ref={sheet} className="sheet p-4" aria-label="Receipt">
        {panel}
        <button type="button" className="btn mt-4 w-full" onClick={() => sheet.current?.close()}>Close receipt</button>
      </dialog>
    </div>
  );
}
