import type { TraceRow } from "@/lib/types";

const show = (v: number | null, unit = "") => (v === null ? "not reported" : `${v.toLocaleString("en")}${unit}`);

export function TraceTable({ trace }: { trace: TraceRow[] }) {
  const head = ["Step", "Model", "Tokens in", "Tokens out", "Time", "Result"];
  return (
    <table className="panel block w-full text-sm md:table">
      <caption className="sr-only">AI calls in this run</caption>
      <thead className="hidden md:table-header-group"><tr>{head.map((h) => <th key={h} scope="col" className="p-3 text-left font-medium text-muted">{h}</th>)}</tr></thead>
      <tbody className="block md:table-row-group">
        {trace.map((t, i) => (
          <tr key={i} className="block border-t border-line p-3 first:border-t-0 md:table-row md:p-0">
            {[t.purpose, `${t.provider} ${t.model}`, show(t.inputTokens), show(t.outputTokens), show(t.latencyMs, " ms"), t.ok ? "ok" : `failed: ${t.errorCode}, moved on`].map((v, n) => (
              <td key={n} className="flex justify-between gap-4 break-all py-1 font-code md:table-cell md:p-3"><span className="font-sans text-muted md:hidden">{head[n]}</span>{v}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
