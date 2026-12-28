import type { RunView } from "@/lib/types";
import exorank from "./exorank.json";
import storeOpsAgent from "./store-ops-agent.json";
import tokenlens from "./tokenlens.json";

export const examples = [tokenlens, exorank, storeOpsAgent] as unknown as RunView[];
export const findExample = (id: string) => examples.find((e) => e.id === id);
