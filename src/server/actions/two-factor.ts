"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/server/auth";
import { authErrorMessage } from "@/server/auth/errors";
import { assertViewer } from "@/server/auth/session";
import { audit } from "@/server/services/audit";
import type { ActionResult } from "./run";

/** Step one: confirm the password, then we return the setup link (for the QR) and backup codes */
export async function beginTwoFactorAction(input: { password: string }): Promise<ActionResult<{ totpURI: string; backupCodes: string[] }>> {
  const parsed = z.object({ password: z.string().min(1) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "اكتب كلمة المرور." };
  try {
    await assertViewer();
    const r = await auth.api.enableTwoFactor({ body: { password: parsed.data.password }, headers: await headers() });
    const data = r as unknown as { totpURI: string; backupCodes: string[] };
    return { ok: true, data: { totpURI: data.totpURI, backupCodes: data.backupCodes } };
  } catch (err) {
    const { code, message } = authErrorMessage(err);
    if (code === "INVALID_PASSWORD") return { ok: false, error: "كلمة المرور غير صحيحة." };
    return { ok: false, error: message };
  }
}

/** Step two: the first code from the app proves the setup succeeded, and only then is two-factor enabled */
export async function confirmTwoFactorAction(input: { code: string; next?: string }): Promise<ActionResult<undefined>> {
  const code = String(input.code ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { ok: false, error: "الرمز 6 أرقام." };
  try {
    const v = await assertViewer();
    await auth.api.verifyTOTP({ body: { code }, headers: await headers() });
    await audit(v.id, "security.2fa_enabled", { type: "user", id: v.id }, "فعّل التحقق بخطوتين");
  } catch (err) {
    return { ok: false, error: authErrorMessage(err, "الرمز غير صحيح. تأكد من ضبط الوقت في هاتفك ثم أعد المحاولة.").message };
  }
  redirect(input.next && input.next.startsWith("/") && !input.next.startsWith("//") ? (input.next as "/") : "/admin");
}
