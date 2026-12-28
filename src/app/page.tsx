import Link from "next/link";
import { AnnotatedPost } from "@/components/AnnotatedPost";
import { RepoForm } from "@/components/RepoForm";
import { examples } from "@/data/examples";

export default function Home() {
  const hero = examples[0], post = hero.drafts[0];
  return (
    <div className="space-y-16">
      <section className="space-y-6">
        <h1 className="max-w-[16ch] text-2xl md:text-3xl">Posts about your code, with receipts.</h1>
        <p className="text-lg text-muted">Paste a public repo. Every claim links to the commit that proves it.</p>
        <RepoForm />
      </section>
      <section>
        <h2 className="mb-1 text-xl">A post from {hero.repo}</h2>
        <p className="mb-4 text-muted">The marked words are claims. Each number opens its source.</p>
        <AnnotatedPost text={post.text} claims={post.claims} evidence={hero.evidence} />
      </section>
      <section>
        <h2 className="mb-3 text-xl">Saved examples</h2>
        <ul className="panel divide-y divide-line">
          {examples.map((e) => (
            <li key={e.id} className="max-w-none">
              <Link href={`/runs/${e.id}`} className="block p-4 hover:bg-bg"><span className="link font-code">{e.repo}</span><span className="mt-1 block text-muted">{e.drafts[0].text.split("\n")[0]}</span></Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
