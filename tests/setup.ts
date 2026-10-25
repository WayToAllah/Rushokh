// Tests run against a separate database (rasokh_test), and each file starts by wiping it (resetDb)
import { vi } from "vitest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://rasokh:rasokh@localhost:5432/rasokh_test";
process.env.APP_URL ??= "http://localhost:3000";
process.env.BETTER_AUTH_SECRET ??= "test-secret-test-secret-test-secret-000";

// Outside a Next request there are no headers or cookies: services that read them (the activity log) handle that themselves
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, getAll: () => [], set: () => {}, delete: () => {} }),
}));
