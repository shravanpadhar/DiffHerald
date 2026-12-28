// Usage: npx tsx eval/add-labels.ts   (after you fill in eval/labels.csv)
import { readFileSync, writeFileSync } from "node:fs";
import type { EvalResults } from "./score";

const key: Record<string, "baseline" | "diffherald"> = JSON.parse(readFileSync("eval/labels-key.json", "utf8"));
const results: EvalResults = JSON.parse(readFileSync("eval/results.json", "utf8"));
const human = { baseline: { labelled: 0, supported: 0 }, diffherald: { labelled: 0, supported: 0 } };
// The number and the label are the first two columns, so quoted text later in the row does not matter.
for (const m of readFileSync("eval/labels.csv", "utf8").matchAll(/^"?(\d+)"?[,;]"?(supported|not supported)"?[,;]/gim)) {
  const arm = key[m[1]];
  if (!arm) continue;
  human[arm].labelled++;
  if (m[2].toLowerCase() === "supported") human[arm].supported++;
}
writeFileSync("eval/results.json", JSON.stringify({ ...results, human }, null, 1) + "\n");
console.log(human);
