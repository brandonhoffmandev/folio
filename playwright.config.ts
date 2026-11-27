import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against a production build. They wipe and re-seed the
 * database named by E2E_DATABASE_URL, so they refuse to run without it: point
 * it at a throwaway database, never a real one.
 */
const PORT = 3300;
const databaseUrl = process.env.E2E_DATABASE_URL;
if (!databaseUrl) {
  throw new Error("Set E2E_DATABASE_URL to a disposable Postgres database. The suite wipes it before running.");
}

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx next build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    timeout: 300_000,
    reuseExistingServer: false,
    env: { DATABASE_URL: databaseUrl },
  },
});
