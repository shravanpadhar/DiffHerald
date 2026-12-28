"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <div className="space-y-4"><h1 className="text-2xl">This page could not load.</h1><p className="text-muted">The database may be waking up, or this site is not fully set up yet. Saved examples on the home page still work.</p><button className="btn" onClick={reset}>Try again</button></div>;
}
