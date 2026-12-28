import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { hookScore, type HookModel } from "./features";

export type HookMetrics = {
  task: string; pairs: { train: number; valid: number; test: number }; C: number; valid_acc: number;
  test: { random: number; shorter_title_wins: number; style_features_only: number; full_model: number; full_model_ci95: [number, number] };
};

function load<T>(file: string): T | null {
  try { return JSON.parse(readFileSync(join(process.cwd(), "ml", file), "utf8")) as T; } catch { return null; }
}

let model: HookModel | null | undefined;
export const hookModel = () => (model === undefined ? (model = load<HookModel>("hook_model.json")) : model);
export const hookMetrics = () => load<HookMetrics>("hook_metrics.json");

/** null means the Kaggle files are not in the repo yet: the UI then says "Not measured yet". */
export function percentile(text: string): number | null {
  const m = hookModel();
  return m ? hookScore(text, m).percentile : null;
}
