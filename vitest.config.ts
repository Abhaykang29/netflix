import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["apps/server/src/**/*.test.ts"],
    exclude: ["node_modules/**", ".vinext/**", "apps/server/dist/**"],
  },
});
