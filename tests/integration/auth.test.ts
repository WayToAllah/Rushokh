import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import bcrypt from "bcryptjs";
import { desc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { auth } from "@/server/auth";
import { verifyLegacyJwt } from "@/server/auth/legacy-session";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import { makeStage, makeUser, resetDb } from "../helpers/factory";

beforeEach(resetDb);

const lastMail = async (template: string) => (await db.select().from(s.emailLog).where(eq(s.emailLog.template, template)).orderBy(desc(s.emailLog.id)).limit(1))[0];
const h = () => new Headers();

describe("signup and email verification", () => {
  it("a new account gets a profile in the first stage and an email-verification link, and login is refused before verifying", async () => {
    const one = await makeStage({ title: "الأولى", position: 1, lessons: [{}] });
    const body = { name: "طالب جديد", email: "New@Student.test", password: "password123", gender: "female", phone: "0100", callbackURL: "/verified" };
    await auth.api.signUpEmail({ body, headers: h() });
    const [u] = await db.select().from(s.users).where(eq(s.users.email, "new@student.test"));
    expect(u).toMatchObject({ role: "student", emailVerified: false });
    const [p] = await db.select().from(s.studentProfiles).where(eq(s.studentProfiles.userId, u!.id));
    expect(p).toMatchObject({ gender: "female", phone: "0100", currentStageId: one.stageId });
    const mail = await lastMail("verifyEmail");
    expect(mail!.to).toBe("new@student.test");
    expect(mail!.devBody).toContain("/api/auth/verify-email?token=");
    // The email doesn't contain the name the registrant typed
    expect(mail!.devBody).not.toContain("طالب جديد");
    await expect(auth.api.signInEmail({ body: { email: "new@student.test", password: "password123" }, headers: h() })).rejects.toMatchObject({ body: { code: "EMAIL_NOT_VERIFIED" } });
  });

  it("registering with an existing email doesn't reveal that and sends its owner a heads-up instead", async () => {
    await makeUser({ email: "taken@student.test" });
    await auth.api.signUpEmail({ body: { name: "x", email: "taken@student.test", password: "password123" }, headers: h() });
    expect((await lastMail("existingAccountSignup"))!.to).toBe("taken@student.test");
  });
});

describe("login", () => {
  it("an old password (bcrypt) works once then is upgraded", async () => {
    const st = await makeUser({ email: "old@student.test" });
    await db.update(s.accounts).set({ password: bcrypt.hashSync("old-password", 10) }).where(eq(s.accounts.userId, st.id));
    const r = await auth.api.signInEmail({ body: { email: "old@student.test", password: "old-password" }, headers: h() });
    expect("token" in r && r.token).toBeTruthy();
    const [a] = await db.select().from(s.accounts).where(eq(s.accounts.userId, st.id));
    expect(a!.password!.startsWith("$2")).toBe(false);
    await expect(auth.api.signInEmail({ body: { email: "old@student.test", password: "old-password" }, headers: h() })).resolves.toBeTruthy();
  });

  it("a suspended account can't log in", async () => {
    const st = await makeUser({ email: "sus@student.test" });
    await db.update(s.users).set({ status: "suspended" }).where(eq(s.users.id, st.id));
    await expect(auth.api.signInEmail({ body: { email: "sus@student.test", password: "password123" }, headers: h() })).rejects.toMatchObject({ body: { code: "ACCOUNT_SUSPENDED" } });
  });
});

describe("password reset", () => {
  it("a one-time link, then the old sessions end and a 'password changed' email arrives", async () => {
    const st = await makeUser({ email: "reset@student.test" });
    await db.insert(s.sessions).values({ id: "s-old", token: "t-old", userId: st.id, expiresAt: new Date(Date.now() + 86400_000) });
    await auth.api.requestPasswordReset({ body: { email: "reset@student.test", redirectTo: "/reset-password" }, headers: h() });
    const link = (await lastMail("resetPassword"))!.devBody!.match(/reset-password\/([A-Za-z0-9]+)/)![1]!;
    await auth.api.resetPassword({ body: { token: link, newPassword: "brand-new-pass" }, headers: h() });
    expect(await db.select().from(s.sessions).where(eq(s.sessions.userId, st.id))).toHaveLength(0);
    expect((await lastMail("passwordChanged"))!.to).toBe("reset@student.test");
    await expect(auth.api.resetPassword({ body: { token: link, newPassword: "another-pass-1" }, headers: h() })).rejects.toBeTruthy();
    await expect(auth.api.signInEmail({ body: { email: "reset@student.test", password: "brand-new-pass" }, headers: h() })).resolves.toBeTruthy();
  });

  it("a request for an unregistered email succeeds the same way without sending anything", async () => {
    await auth.api.requestPasswordReset({ body: { email: "nobody@student.test", redirectTo: "/reset-password" }, headers: h() });
    expect(await lastMail("resetPassword")).toBeUndefined();
  });
});

describe("migrating old sessions", () => {
  const sign = (payload: object, secret: string) => {
    const b = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const head = b({ alg: "HS256", typ: "JWT" });
    const body = b(payload);
    return `${head}.${body}.${createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url")}`;
  };
  it("accepts a valid token only", () => {
    const exp = Math.floor(Date.now() / 1000) + 60;
    expect(verifyLegacyJwt(sign({ id: 7, role: "student", exp }, "k".repeat(32)), "k".repeat(32))).toEqual({ id: 7, role: "student" });
    expect(verifyLegacyJwt(sign({ id: 7, role: "student", exp }, "other-secret"), "k".repeat(32))).toBeNull();
    expect(verifyLegacyJwt(sign({ id: 7, role: "student", exp: 1 }, "k".repeat(32)), "k".repeat(32))).toBeNull();
    expect(verifyLegacyJwt(sign({ id: 7, role: "owner", exp }, "k".repeat(32)), "k".repeat(32))).toBeNull();
  });
});

describe("migrating old data", () => {
  it("the script moves the fixture database and the counts match", () => {
    const out = execFileSync("npx", ["tsx", "--conditions=react-server", "scripts/import-legacy.ts", "tests/fixtures/legacy.db", "--commit", "--force"], {
      env: { ...process.env, NODE_ENV: "test" },
      encoding: "utf8",
    });
    expect(out).toContain("✓ تم النقل.");
    expect(out).not.toContain("✗");
  }, 60000);
});
