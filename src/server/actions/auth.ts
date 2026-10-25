"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/server/auth";
import { authErrorMessage, safeNext } from "@/server/auth/errors";
import { isStaff } from "@/server/auth/permissions";
import { GENDERS } from "@/server/db/schema";
import { getSetting } from "@/server/services/settings";
import { fieldErrorsOf, type ActionResult } from "./run";

const email = z.string().trim().toLowerCase().email("اكتب بريدًا إلكترونيًا صحيحًا.").max(200);
const password = z.string().min(8, "كلمة المرور يجب أن تكون 8 أحرف على الأقل.").max(128, "كلمة المرور طويلة جدًا.");

async function withCaptcha(token: FormDataEntryValue | null) {
  const h = new Headers(await headers());
  if (typeof token === "string" && token) h.set("x-captcha-response", token);
  return h;
}

export type AuthFormState = ActionResult<undefined> | null;

/* ---------------------------------- Login ---------------------------------- */

export async function loginAction(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  const parsed = z.object({ email, password: z.string().min(1, "اكتب كلمة المرور.") }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: "راجع الحقول المظللة.", fieldErrors: fieldErrorsOf(parsed.error) };

  let result: Awaited<ReturnType<typeof auth.api.signInEmail>>;
  try {
    result = await auth.api.signInEmail({
      body: { email: parsed.data.email, password: parsed.data.password, rememberMe: form.get("remember") === "on", callbackURL: "/verified" },
      headers: await headers(),
    });
  } catch (err) {
    const { message } = authErrorMessage(err);
    return { ok: false, error: message };
  }
  const next = form.get("next");
  if ("twoFactorRedirect" in result && result.twoFactorRedirect) {
    redirect(`/login/two-factor?next=${encodeURIComponent(safeNext(next, "/admin"))}`);
  }
  const role = (result as { user?: { role?: string } }).user?.role ?? "student";
  redirect(safeNext(next, isStaff(role as never) ? "/admin" : "/learn") as never);
}

export async function verifyTwoFactorAction(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  const code = String(form.get("code") ?? "").replace(/\s|-/g, "");
  const useBackup = form.get("mode") === "backup";
  if (!code) return { ok: false, error: "اكتب الرمز.", fieldErrors: { code: "اكتب الرمز." } };
  try {
    if (useBackup) await auth.api.verifyBackupCode({ body: { code, trustDevice: form.get("trust") === "on" }, headers: await headers() });
    else await auth.api.verifyTOTP({ body: { code, trustDevice: form.get("trust") === "on" }, headers: await headers() });
  } catch (err) {
    return { ok: false, error: authErrorMessage(err).message };
  }
  redirect(safeNext(form.get("next"), "/admin") as never);
}

/* ---------------------------------- Signup ---------------------------------- */

const registerSchema = z
  .object({
    name: z.string().trim().min(3, "اكتب اسمك الكامل.").max(80, "الاسم طويل جدًا."),
    email,
    gender: z.enum(GENDERS, { message: "اختر النوع." }),
    phone: z
      .string()
      .trim()
      .max(30)
      .regex(/^[+\d\s()-]*$/, "رقم الهاتف غير صحيح.")
      .optional()
      .transform((v) => v || undefined),
    password,
    confirm: z.string(),
    consent: z.literal("on", { message: "يجب الموافقة على سياسة الخصوصية وشروط الاستخدام." }),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "كلمتا المرور غير متطابقتين." });

export async function registerAction(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  if (!(await getSetting("registrationOpen"))) return { ok: false, error: "التسجيل مغلق حاليًا." };
  const parsed = registerSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: "راجع الحقول المظللة.", fieldErrors: fieldErrorsOf(parsed.error) };
  const { name, gender, phone } = parsed.data;
  try {
    // gender and phone go to the student profile (see databaseHooks in auth/index.ts)
    const body = { name, email: parsed.data.email, password: parsed.data.password, gender, phone, callbackURL: "/verified" };
    await auth.api.signUpEmail({
      body,
      headers: await withCaptcha(form.get("cf-turnstile-response")),
    });
  } catch (err) {
    const { code, message } = authErrorMessage(err);
    if (code === "PASSWORD_TOO_SHORT") return { ok: false, error: message, fieldErrors: { password: message } };
    return { ok: false, error: message };
  }
  // The same response whether the email was new or registered before: we don't reveal who has an account
  redirect(`/check-email?email=${encodeURIComponent(parsed.data.email)}`);
}

export async function resendVerificationAction(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  const parsed = email.safeParse(form.get("email"));
  if (!parsed.success) return { ok: false, error: "البريد الإلكتروني غير صحيح." };
  try {
    await auth.api.sendVerificationEmail({ body: { email: parsed.data, callbackURL: "/verified" }, headers: await headers() });
  } catch (err) {
    const { code, message } = authErrorMessage(err);
    if (code === "RATE_LIMITED") return { ok: false, error: message };
    // Any other error (already-verified email, unregistered email) gets the same response, so we don't reveal anything
  }
  return { ok: true, data: undefined, message: "إن كان البريد مسجلًا ولم يُؤكَّد بعد، فسيصلك رابط جديد خلال دقيقة." };
}

/* ---------------------------------- Password reset ---------------------------------- */

export async function forgotPasswordAction(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  const parsed = email.safeParse(form.get("email"));
  if (!parsed.success) return { ok: false, error: "اكتب بريدًا إلكترونيًا صحيحًا.", fieldErrors: { email: "اكتب بريدًا إلكترونيًا صحيحًا." } };
  try {
    await auth.api.requestPasswordReset({ body: { email: parsed.data, redirectTo: "/reset-password" }, headers: await withCaptcha(form.get("cf-turnstile-response")) });
  } catch (err) {
    const { code, message } = authErrorMessage(err);
    if (code === "RATE_LIMITED" || code === "MISSING_RESPONSE" || code === "VERIFICATION_FAILED") return { ok: false, error: message };
    console.error("[auth] forgot-password:", err);
  }
  return { ok: true, data: undefined, message: "إن كان هذا البريد مسجلًا لدينا، فستصلك رسالة فيها رابط لتعيين كلمة مرور جديدة خلال دقائق. الرابط صالح 30 دقيقة." };
}

export async function resetPasswordAction(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  const parsed = z
    .object({ token: z.string().min(10), password, confirm: z.string() })
    .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "كلمتا المرور غير متطابقتين." })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: "راجع الحقول المظللة.", fieldErrors: fieldErrorsOf(parsed.error) };
  try {
    await auth.api.resetPassword({ body: { token: parsed.data.token, newPassword: parsed.data.password }, headers: await headers() });
  } catch (err) {
    return { ok: false, error: authErrorMessage(err).message };
  }
  redirect("/login?reset=1");
}

/* ---------------------------------- Logout ---------------------------------- */

export async function logoutAction() {
  try {
    await auth.api.signOut({ headers: await headers() });
  } catch {
    // The session ended anyway
  }
  redirect("/login");
}
