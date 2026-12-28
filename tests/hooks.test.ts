import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hookScore, tokens, type HookModel } from "@/lib/hooks/features";

const trained = existsSync("ml/hook_model.json") && existsSync("ml/hook_parity.json");

describe("hook scorer", () => {
  const m: HookModel = { version: 1, buckets: 16384, dense_names: [], dense: [1, ...Array(13).fill(0)], hashed: {}, percentiles: Array.from({ length: 101 }, (_, i) => i / 100) };
  it("splits words like Python", () => expect(tokens("Café v2.0: 30%")).toEqual(["caf", "v2", "0", "30"]));
  it("adds the dense part", () => expect(hookScore("one two three", m).raw).toBeCloseTo(0.3, 9));
  it("keeps the percentile between 0 and 100", () => {
    expect(hookScore("", m).percentile).toBe(0);
    expect(hookScore("a ".repeat(30), m).percentile).toBe(100);
  });
  // Skipped only until the three Kaggle files are in ml/. Then it runs on every push.
  it.skipIf(!trained)("matches Python on every parity row", () => {
    const model = JSON.parse(readFileSync("ml/hook_model.json", "utf8")) as HookModel;
    const rows = JSON.parse(readFileSync("ml/hook_parity.json", "utf8")) as { text: string; score: number }[];
    expect(rows.length).toBeGreaterThan(50);
    for (const r of rows) expect(Math.abs(hookScore(r.text, model).raw - r.score), r.text).toBeLessThan(1e-6);
  });
  it("has all three model files or none", () => {
    const n = ["hook_model.json", "hook_metrics.json", "hook_parity.json"].filter((f) => existsSync(`ml/${f}`)).length;
    expect([0, 3]).toContain(n);
  });
});
