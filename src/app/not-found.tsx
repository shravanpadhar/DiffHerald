import Link from "next/link";

export default function NotFound() {
  return <div className="space-y-4"><h1 className="text-2xl">This page does not exist.</h1><p className="text-muted">Demo runs are deleted after 14 days, so an old link can stop working.</p><Link href="/" className="btn">Go to the home page</Link></div>;
}
