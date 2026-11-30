import { defineConfig } from "vitest/config";
import { resolve } from "path";
export default defineConfig({ resolve: { alias: { "@": resolve(__dirname, "src") } }, test: { environment: "node", setupFiles: ["tests/setup.ts"], testTimeout: 30000, include: ["tests/**/*.test.ts"] } });
