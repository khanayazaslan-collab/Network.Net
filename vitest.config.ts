import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: "@shared", replacement: `${projectRoot}shared` },
      { find: "@", replacement: projectRoot },
    ],
  },
  test: {
    include: ["tests/**/*.test.ts"],
  },
});
