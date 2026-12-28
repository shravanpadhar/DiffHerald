import type { Metadata } from "next";
import { LoginForm } from "@/components/LoginForm";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };
export default function LoginPage() {
  return <div className="space-y-6"><h1 className="text-2xl">Owner desk</h1><p className="text-muted">Only the owner of this site can sign in. The demo needs no account.</p><LoginForm /></div>;
}
