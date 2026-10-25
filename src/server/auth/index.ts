import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import { legacySession } from "./legacy-session";
import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import { sendEmail } from "@/server/email/send";
import { env, isProd } from "@/server/env";
import { firstStageId } from "@/server/services/stages";

const appUrl = (path: string) => new URL(path, env.APP_URL).toString();

// Extra data on the signup form (beyond name, email and password) saved in the student profile
const signupExtras = z.object({
  gender: z.enum(s.GENDERS),
  phone: z.string().trim().max(30).optional().nullable(),
});

/**
 * Passwords: new accounts use scrypt (the library default).
 * Accounts migrated from the old system keep their bcrypt hash so students log in with the same password,
 * and on the first successful login the hash is upgraded to scrypt automatically (see hooks.after below).
 */
const isBcrypt = (hash: string) => /^\$2[aby]\$/.test(hash);

export const auth = betterAuth({
  appName: "رسوخ",
  baseURL: env.APP_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.APP_URL],

  /**
   * All account operations go through the site's Server Actions (they check the site's settings, apply request limits,
   * and verify Turnstile). So we close their direct HTTP paths, otherwise anyone could bypass these protections
   * by calling /api/auth directly. Closing applies to HTTP requests only, not to auth.api calls on the server.
   * The only things left open: the email verification link, the password-reset link, reading the session, and logout.
   */
  disabledPaths: [
    "/sign-up/email",
    "/sign-in/email",
    "/request-password-reset",
    "/reset-password",
    "/send-verification-email",
    "/change-password",
    "/change-email",
    "/update-user",
    "/delete-user",
    "/set-password",
    "/list-sessions",
    "/revoke-session",
    "/revoke-sessions",
    "/revoke-other-sessions",
    "/list-accounts",
    "/two-factor/enable",
    "/two-factor/disable",
    "/two-factor/get-totp-uri",
    "/two-factor/verify-totp",
    "/two-factor/verify-backup-code",
    "/two-factor/generate-backup-codes",
    "/two-factor/send-otp",
    "/two-factor/verify-otp",
  ],

  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: s.users,
      session: s.sessions,
      account: s.accounts,
      verification: s.verifications,
      twoFactor: s.twoFactors,
      rateLimit: s.rateLimits,
    },
  }),

  user: {
    // Changing email: a confirmation link to the new email, and the change happens only after clicking it
    changeEmail: { enabled: true },
    additionalFields: {
      role: { type: "string", input: false, defaultValue: "student", required: false },
      status: { type: "string", input: false, defaultValue: "active", required: false },
    },
  },

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    autoSignIn: false,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: 30 * 60,
    revokeSessionsOnPasswordReset: true,
    password: {
      hash: hashPassword,
      verify: async ({ hash, password }) => (isBcrypt(hash) ? bcrypt.compare(password, hash) : verifyPassword({ hash, password })),
    },
    sendResetPassword: async ({ user, url }) => {
      await sendEmail(user.email, "resetPassword", { name: user.name, url });
    },
    onPasswordReset: async ({ user }) => {
      await sendEmail(user.email, "passwordChanged", { name: user.name, url: appUrl("/forgot-password") });
    },
    onExistingUserSignUp: async ({ user }) => {
      await sendEmail(user.email, "existingAccountSignup", {
        name: user.name,
        loginUrl: appUrl("/login"),
        resetUrl: appUrl("/forgot-password"),
      });
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail(user.email, "verifyEmail", { url });
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    // No cookie-cached sessions: suspending an account or logging out from another device applies immediately
    cookieCache: { enabled: false },
    freshAge: 60 * 15,
  },

  // A general limit on the remaining open HTTP paths. The account operations' limits are in the Server Actions (services/limits.ts)
  rateLimit: { enabled: env.NODE_ENV !== "test", storage: "database", window: 60, max: 60 },

  advanced: {
    cookiePrefix: "rasokh",
    useSecureCookies: isProd,
    ipAddress: {
      // The site sits behind a Cloudflare tunnel on the same machine: the visitor's real address comes in this header only
      ipAddressHeaders: ["cf-connecting-ip"],
    },
  },

  databaseHooks: {
    user: {
      create: {
        // Every new student gets a profile placed in the first stage
        after: async (user, ctx) => {
          if ((user as { role?: string }).role && (user as { role?: string }).role !== "student") return;
          const extras = signupExtras.safeParse(ctx?.body ?? {});
          await db
            .insert(s.studentProfiles)
            .values({
              userId: user.id,
              gender: extras.success ? extras.data.gender : null,
              phone: extras.success ? extras.data.phone || null : null,
              currentStageId: await firstStageId(),
            })
            .onConflictDoNothing();
        },
      },
    },
    session: {
      create: {
        // A suspended or deleted account can't open a new session
        before: async (session) => {
          const [u] = await db.select({ status: s.users.status, deletedAt: s.users.deletedAt }).from(s.users).where(eq(s.users.id, session.userId));
          if (!u || u.deletedAt) throw new APIError("UNAUTHORIZED", { message: "الحساب غير موجود." });
          if (u.status === "suspended") {
            throw new APIError("FORBIDDEN", { message: "تم إيقاف هذا الحساب. للاستفسار تواصل مع إدارة المنصة.", code: "ACCOUNT_SUSPENDED" });
          }
        },
      },
    },
  },

  hooks: {
    after: createAuthMiddleware(async (ctx) => {
      // Upgrade an old (bcrypt) password hash to scrypt right after a successful login
      if (ctx.path !== "/sign-in/email") return;
      const userId = ctx.context.newSession?.user.id;
      const password = (ctx.body as { password?: string } | undefined)?.password;
      if (!userId || !password) return;
      const [acct] = await db
        .select({ id: s.accounts.id, password: s.accounts.password })
        .from(s.accounts)
        .where(and(eq(s.accounts.userId, userId), eq(s.accounts.providerId, "credential")));
      if (acct?.password && isBcrypt(acct.password)) {
        await db
          .update(s.accounts)
          .set({ password: await hashPassword(password), updatedAt: new Date() })
          .where(eq(s.accounts.id, acct.id));
      }
    }),
  },

  plugins: [
    twoFactor({ issuer: "رسوخ", skipVerificationOnEnable: false, backupCodeOptions: { amount: 10, storeBackupCodes: "encrypted" } }),
    legacySession(env.LEGACY_JWT_SECRET),
    // Must be last: lets server actions set the session cookie
    nextCookies(),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
