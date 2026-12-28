import type { Metadata } from "next";
import { HookLab } from "@/components/HookLab";
import { NotMeasured } from "@/components/notices";
import { hookModel } from "@/lib/hooks/model";

export const metadata: Metadata = { title: "Hook lab" };

export default function HooksPage() {
  return (
    <div className="space-y-10">
      <div className="space-y-3">
        <h1 className="text-2xl">Compare openings</h1>
        <p className="text-muted">Write up to five openings for the same story. A small model compares them with Hacker News titles.</p>
      </div>
      {hookModel() ? <HookLab /> : <NotMeasured>The model has to be trained once in the Kaggle notebook in the <code>ml</code> folder. After its files are added, this page scores openings.</NotMeasured>}
      <section className="space-y-3">
        <h2 className="text-xl">What the signal means</h2>
        <p>The number says how an opening compares with Hacker News titles in our test set. It reflects topic and wording on Hacker News, not reach on X.</p>
        <p>Use it to compare openings for one story, where the topic stays the same. That use has not been validated.</p>
      </section>
    </div>
  );
}
