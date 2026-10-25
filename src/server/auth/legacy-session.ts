import { createHmac, timingSafeEqual } from "node:crypto";
import type { BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";

/** Verifies an old-system JWT (HS256) and returns its contents, or null */
export function verifyLegacyJwt(token: string, secret: string): { id: number; role: "student" | "admin" } | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [h, p, sig] = parts as [string, string, string];
  try {
    const header = JSON.parse(Buffer.from(h, "base64url").toString());
    if (header.alg !== "HS256") return null;
    const expected = createHmac("sha256", secret).update(`${h}.${p}`).digest();
    const given = Buffer.from(sig, "base64url");
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const payload = JSON.parse(Buffer.from(p, "base64url").toString());
    if (typeof payload.exp === "number" && payload.exp * 1000 < Date.now()) return null;
    if (!Number.isInteger(payload.id) || (payload.role !== "student" && payload.role !== "admin")) return null;
    return { id: payload.id, role: payload.role };
  } catch {
    return null;
  }
}

/**
 * Moving old-system sessions: the old browser keeps the JWT in localStorage. On the first visit after the move
 * the page sends it once to this path, which verifies it with the old key and gives the user a new session
 * (an httpOnly cookie), then deletes it from the browser. So no student is asked to log in again.
 * Works only if LEGACY_JWT_SECRET is set, and can be disabled by removing it after the transition period.
 */
export const legacySession = (secret: string | undefined) =>
  ({
    id: "legacy-session",
    endpoints: {
      exchangeLegacySession: createAuthEndpoint("/legacy-session", { method: "POST", body: z.object({ token: z.string().min(10).max(4000) }) }, async (ctx) => {
        if (!secret) throw ctx.error("NOT_FOUND");
        const claims = verifyLegacyJwt(ctx.body.token, secret);
        if (!claims) throw ctx.error("UNAUTHORIZED", { message: "invalid legacy token" });
        const [user] = await db
          .select({ id: s.users.id, role: s.users.role })
          .from(s.users)
          .where(claims.role === "student" ? eq(s.users.legacyStudentId, claims.id) : eq(s.users.legacyAdminId, claims.id));
        if (!user) throw ctx.error("UNAUTHORIZED", { message: "unknown legacy user" });
        const session = await ctx.context.internalAdapter.createSession(user.id);
        const full = await ctx.context.internalAdapter.findUserById(user.id);
        if (!session || !full) throw ctx.error("UNAUTHORIZED");
        await setSessionCookie(ctx, { session, user: full });
        return ctx.json({ role: user.role });
      }),
    },
  }) satisfies BetterAuthPlugin;
