// Run by scripts/phone-test.mts, which builds and serves the site first.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  outputDir: "../../test-results/phone",
  reporter: "list",
  use: {
    ...devices["Pixel 7"],
    baseURL: "http://localhost:3104",
  },
});
