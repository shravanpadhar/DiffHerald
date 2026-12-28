import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  resolve: { alias: { "@": path("./src"), "server-only": path("./tests/stubs/empty.ts") } },
  test: { include: ["tests/**/*.test.ts"], testTimeout: 20_000, hookTimeout: 40_000, unstubGlobals: true, unstubEnvs: false },
});
