import { defineConfig, devices } from "@playwright/test";
import { readFileSync } from "node:fs";

const config = JSON.parse(readFileSync("ui-preview.config.json", "utf8")) as {
  baseURL: string;
  viewports: { name: string; width: number; height: number; colorScheme: "light" | "dark" }[];
};

export default defineConfig({
  testDir: "./tests/ui-audit",
  testMatch: "**/*.spec.ts",
  snapshotPathTemplate: "{testDir}/__screenshots__/{projectName}/{arg}{ext}",
  updateSnapshots: "none",
  workers: 1,
  timeout: 90000,
  use: { baseURL: config.baseURL },
  projects: config.viewports.map((viewport) => ({
    name: viewport.name,
    use: {
      ...devices["Desktop Chrome"],
      viewport: { width: viewport.width, height: viewport.height },
      colorScheme: viewport.colorScheme,
      reducedMotion: "reduce",
    },
  })),
  webServer: {
    command: "pnpm exec ui-preview serve",
    url: new URL("/ui-preview", config.baseURL).href,
    reuseExistingServer: false,
    timeout: 240000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 10000 },
  },
});
