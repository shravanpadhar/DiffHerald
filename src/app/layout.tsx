import type { Metadata } from "next";
import { Bricolage_Grotesque, Instrument_Sans, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const heading = Bricolage_Grotesque({ subsets: ["latin"], weight: "600", variable: "--font-heading" });
const body = Instrument_Sans({ subsets: ["latin"], variable: "--font-body" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono-face" });

export const metadata: Metadata = {
  title: { default: "DiffHerald: posts with receipts", template: "%s | DiffHerald" },
  description: "Paste a public repo. Every claim links to the commit that proves it.",
};

const nav = [["/hooks", "Hook lab"], ["/evals", "Results"], ["/about", "About"], ["/desk", "Desk"]];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${heading.variable} ${body.variable} ${mono.variable}`}>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-10 focus:bg-surface focus:p-3">Skip to content</a>
        <header className="border-b border-line">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 px-4 py-1">
            <Link href="/" className="flex min-h-11 items-center font-head text-lg">DiffHerald</Link>
            <nav aria-label="Main">
              <ul className="-mx-2 flex flex-wrap">
                {nav.map(([href, label]) => <li key={href}><Link href={href} className="flex min-h-11 items-center px-2 text-muted hover:text-ink sm:px-3">{label}</Link></li>)}
              </ul>
            </nav>
          </div>
        </header>
        <main id="main" className="mx-auto max-w-6xl px-4 py-10">{children}</main>
        <footer className="mx-auto max-w-6xl px-4 pb-10 text-sm text-muted">
          <p className="border-t border-line pt-6">The checker proves that a quote exists and that its numbers and result words match. It cannot prove that a sentence uses the quote with the right meaning, or that the commit message is true. That is why a person approves every post.</p>
        </footer>
      </body>
    </html>
  );
}
