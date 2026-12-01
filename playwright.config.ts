import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { loadTestEnv } from "./e2e/env";

// Runs when the config is loaded: before the web servers, setup and any test.
const testEnv = loadTestEnv();
// Not 3000, so a normal dev server can keep running.
const baseURL = "http://localhost:3100";
const blockEnvLocal = path.resolve(__dirname, "e2e/block-env-local.cjs");

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  // One database is shared by every test.
  workers: 1,
  retries: 1,
  reporter: [["list"], ["./e2e/server-log-reporter.ts"]],
  use: {
    baseURL,
    // Also keeps the trace of a first attempt that fails and then passes.
    trace: "retain-on-failure",
    // The browser cannot reach real GitHub either.
    launchOptions: { args: ["--host-resolver-rules=MAP github.com ~NOTFOUND, MAP *.github.com ~NOTFOUND"] },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // A server that is already running may be using real credentials: never reuse.
  webServer: [
    {
      command: "node --import tsx e2e/fake-github-server.ts",
      url: `${testEnv.GITHUB_API_URL}/__health`,
      reuseExistingServer: false,
    },
    {
      command: "npm run dev -- --port 3100",
      // Shows compile and request lines, which the log reporter also saves.
      stdout: "pipe",
      url: `${baseURL}/api/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...testEnv,
        E2E: "1",
        NEXT_DIST_DIR: ".next-e2e",
        NEXT_PUBLIC_APP_URL: baseURL,
        NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --require "${blockEnvLocal}"`,
      },
    },
  ],
});
