import "server-only";
import { z } from "zod";

/**
 * Every environment variable the app reads is declared and validated here.
 * The server refuses to start with a clear message instead of failing later at runtime.
 */
const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().url(),
    APP_URL: z.string().url(),
    BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),

    // Email (Resend). Without a key, emails are only written to the log table (development and tests).
    RESEND_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().default("رسوخ <noreply@rusuokh.com>"),
    EMAIL_REPLY_TO: z.string().email().optional(),
    // For a test copy (beta) with real data: emails go only to these addresses or domains (comma-separated: a@x.com,@team.com).
    // Others are recorded as suppressed so a test on the copy never reaches a real student.
    EMAIL_ALLOWLIST: z
      .string()
      .optional()
      .transform((v) => (v ? v.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean) : null)),

    // Cloudflare Turnstile against automated signups. Disabled if unset.
    TURNSTILE_SITE_KEY: z.string().optional(),
    TURNSTILE_SECRET_KEY: z.string().optional(),

    // Only used to migrate old-system sessions without asking students to log in again.
    LEGACY_JWT_SECRET: z.string().optional(),

  })
  .superRefine((v, ctx) => {
    // During the build (next build) there's no sending, so the key is only required when the server runs
    if (v.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build" && process.env.E2E !== "1" && !v.RESEND_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["RESEND_API_KEY"], message: "RESEND_API_KEY is required in production" });
    }
    if (!!v.TURNSTILE_SITE_KEY !== !!v.TURNSTILE_SECRET_KEY) {
      ctx.addIssue({ code: "custom", path: ["TURNSTILE_SECRET_KEY"], message: "Set both TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY, or neither" });
    }
  });

function load() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment variables:\n${lines}`);
  }
  return parsed.data;
}

export const env = load();
export const isProd = env.NODE_ENV === "production";
