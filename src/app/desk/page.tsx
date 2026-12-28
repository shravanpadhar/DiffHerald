import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Desk } from "@/components/Desk";
import { COOKIE, validToken } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Desk", robots: { index: false } };
export default async function DeskPage() {
  if (!(await validToken((await cookies()).get(COOKIE)?.value))) redirect("/desk/login");
  return <Desk />;
}
