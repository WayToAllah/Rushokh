"use server";

import { headers } from "next/headers";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/server/auth";
import { authErrorMessage } from "@/server/auth/errors";
import { assertStudent, assertViewer } from "@/server/auth/session";
import { GENDERS } from "@/server/db/schema";
import * as account from "@/server/services/account";
import { hitLimit } from "@/server/services/limits";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { fieldErrorsOf, run, type ActionResult } from "./run";

export type FormState = ActionResult<undefined> | null;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);

const profileSchema = z.object({
  name: z.string().trim().min(3, "اكتب اسمك الكامل.").max(80),
  gender: z.enum(GENDERS, { message: "اختر النوع." }),
  phone: optionalText(30).refine((v) => !v || /^[+\d\s()-]+$/.test(v), "رقم الهاتف غير صحيح."),
  birthYear: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : null))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 1920 && v <= new Date().getFullYear() - 5), "سنة الميلاد غير صحيحة."),
  city: optionalText(80),
  emailNotifications: z
    .string()
    .optional()
    .transform((v) => v === "on"),
});

export async function updateProfileAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = profileSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: "راجع الحقول المظللة.", fieldErrors: fieldErrorsOf(parsed.error) };
  try {
    const v = await assertStudent();
    await account.updateProfile(v.id, parsed.data);
  } catch (e) {
    return { ok: false, error: e instanceof Error && /[؀-ۿ]/.test(e.message) ? e.message : "تعذّر الحفظ." };
  }
  refresh();
  return { ok: true, data: undefined, message: "تم حفظ بياناتك." };
}

export async function changePasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z
    .object({
      current: z.string().min(1, "اكتب كلمة المرور الحالية."),
      password: z.string().min(8, "كلمة المرور يجب أن تكون 8 أحرف على الأقل.").max(128),
      confirm: z.string(),
    })
    .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "كلمتا المرور غير متطابقتين." })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: "راجع الحقول المظللة.", fieldErrors: fieldErrorsOf(parsed.error) };
  try {
    const v = await assertViewer();
    await hitLimit(`change-pw:${v.id}`, 10, 15 * 60, "محاولات كثيرة.");
    await auth.api.changePassword({
      body: { currentPassword: parsed.data.current, newPassword: parsed.data.password, revokeOtherSessions: true },
      headers: await headers(),
    });
  } catch (err) {
    if (err instanceof UserError) return { ok: false, error: err.message };
    const { code, message } = authErrorMessage(err);
    if (code === "INVALID_PASSWORD") return { ok: false, error: "كلمة المرور الحالية غير صحيحة.", fieldErrors: { current: "كلمة المرور الحالية غير صحيحة." } };
    return { ok: false, error: message };
  }
  return { ok: true, data: undefined, message: "تم تغيير كلمة المرور، وسُجّل خروجك من الأجهزة الأخرى." };
}

export async function changeEmailAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z.string().trim().toLowerCase().email("اكتب بريدًا إلكترونيًا صحيحًا.").safeParse(form.get("email"));
  if (!parsed.success) return { ok: false, error: "اكتب بريدًا إلكترونيًا صحيحًا.", fieldErrors: { email: "اكتب بريدًا إلكترونيًا صحيحًا." } };
  try {
    const v = await assertViewer();
    if (v.email.toLowerCase() === parsed.data) return { ok: false, error: "هذا هو بريدك الحالي." };
    await hitLimit(`change-email:${v.id}`, 5, 60 * 60, "طلبات كثيرة لتغيير البريد.");
    await auth.api.changeEmail({ body: { newEmail: parsed.data, callbackURL: "/account/security?email=changed" }, headers: await headers() });
  } catch (err) {
    if (err instanceof UserError) return { ok: false, error: err.message };
    return { ok: false, error: authErrorMessage(err).message };
  }
  return { ok: true, data: undefined, message: "أرسلنا رابط تأكيد إلى البريد الجديد. لن يتغير بريدك حتى تفتح الرابط." };
}

/** Logging out of a specific device by the session's id (session tokens are never sent to the browser) */
export async function revokeSessionAction(input: { sessionId: string }): Promise<ActionResult<undefined>> {
  return run(z.object({ sessionId: z.string().min(10).max(100) }), input, async ({ sessionId }) => {
    const v = await assertViewer();
    if (sessionId === v.sessionId) throw new UserError("لتسجيل الخروج من هذا الجهاز استخدم «تسجيل الخروج» من القائمة.");
    await db.delete(s.sessions).where(and(eq(s.sessions.id, sessionId), eq(s.sessions.userId, v.id)));
    refresh();
    return undefined;
  });
}

export async function revokeOtherSessionsAction(): Promise<ActionResult<undefined>> {
  return run(z.object({}), {}, async () => {
    await assertViewer();
    await auth.api.revokeOtherSessions({ headers: await headers() });
    refresh();
    return undefined;
  });
}

export async function deleteAccountAction(_: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  if (form.get("confirm") !== "حذف حسابي") return { ok: false, error: "اكتب «حذف حسابي» للتأكيد.", fieldErrors: { confirm: "اكتب «حذف حسابي» للتأكيد." } };
  try {
    const v = await assertStudent();
    await hitLimit(`delete-acct:${v.id}`, 5, 15 * 60, "محاولات كثيرة.");
    // We confirm it's the account owner with their password before deleting
    const ctx = await auth.$context;
    const accounts = await ctx.internalAdapter.findAccounts(v.id);
    const cred = accounts.find((a) => a.providerId === "credential");
    if (!cred?.password || !(await ctx.password.verify({ hash: cred.password, password }))) {
      return { ok: false, error: "كلمة المرور غير صحيحة.", fieldErrors: { password: "كلمة المرور غير صحيحة." } };
    }
    await account.deleteStudentAccount(v.id);
  } catch (err) {
    if (err instanceof UserError) return { ok: false, error: err.message };
    return { ok: false, error: authErrorMessage(err).message };
  }
  redirect("/?deleted=1");
}
