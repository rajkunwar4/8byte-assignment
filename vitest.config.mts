import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/**
 * Test configuration.
 *
 * The suite covers the pure logic — portfolio arithmetic and the Google Finance
 * parser — and deliberately makes no network calls, so it runs fast and gives
 * the same answer whether or not Yahoo and Google are reachable.
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
