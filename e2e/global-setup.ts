import { execSync } from "node:child_process";
import { E2E_DB } from "../playwright.config";

export default function globalSetup() {
  const env = { ...process.env, DATABASE_URL: E2E_DB, APP_URL: "http://localhost:3100", BETTER_AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-0000", NODE_ENV: "development" } as NodeJS.ProcessEnv;
  execSync("npx tsx scripts/migrate.ts", { env, stdio: "inherit" });
  execSync("npx tsx --conditions=react-server scripts/seed-dev.ts --force --e2e", { env, stdio: "inherit" });
}
