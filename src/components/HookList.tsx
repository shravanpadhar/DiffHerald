export function HookList({ hooks }: { hooks: { text: string; percentile: number | null }[] }) {
  if (!hooks.length) return <p className="text-muted">No opening passed the receipt checker.</p>;
  return (
    <ol className="panel divide-y divide-line">
      {hooks.map((h, i) => (
        <li key={i} className="max-w-none p-4">
          <p className="break-words">{h.text}</p>
          <p className="mt-1 text-sm text-muted">{h.percentile === null ? "Hook signal: Not measured yet" : `Hook signal: ${h.percentile}. Higher than ${h.percentile}% of the Hacker News titles in our test set.`}</p>
        </li>
      ))}
    </ol>
  );
}
