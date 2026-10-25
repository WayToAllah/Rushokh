import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests on a production build (npm run build, then the standalone server) and a dedicated database (rasokh_e2e)
 * that's rebuilt at the start of every run with demo data.
 */
const PORT = 3100;
export const E2E_DB = process.env.E2E_DATABASE_URL ?? "postgresql://rasokh:rasokh@localhost:5432/rasokh_e2e";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "ar",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // In environments with a pre-installed browser (no "playwright install"), its path is passed here
    ...(process.env.PW_CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH } } : {}),
  },
  globalSetup: "./e2e/global-setup.ts",
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile\.spec\.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: {
    command: "node .next/standalone/server.js",
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      DATABASE_URL: E2E_DB,
      APP_URL: `http://localhost:${PORT}`,
      BETTER_AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-0000",
      LEGACY_JWT_SECRET: "e2e-legacy-secret-0123456789abcdef",
      // Production mode without Resend: we allow it in browser tests only so emails are written to the log table
      E2E: "1",
      PORT: String(PORT),
      HOSTNAME: "0.0.0.0",
    },
  },
});
