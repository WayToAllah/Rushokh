"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getViewer } from "@/server/auth/session";
import { UserError } from "@/server/errors";
import { clientIp, hitLimit } from "@/server/services/limits";
import { acceptInvite } from "@/server/services/staff";
import { fieldErrorsOf, type ActionResult } from "./run";

export type InviteState = ActionResult<undefined> | null;

export async function acceptInviteAction(_: InviteState, form: FormData): Promise<InviteState> {
  const token = String(form.get("token") ?? "");
  const existing = form.get("mode") === "existing";
  const parsed = existing
    ? { success: true as const, data: {} as { name?: string; password?: string } }
    : z
        .object({
          name: z.string().trim().min(3, "اكتب اسمك الكامل.").max(80),
          password: z.string().min(10, "كلمة مرور فريق الإدارة 10 أحرف على الأقل.").max(128),
          confirm: z.string(),
        })
        .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "كلمتا المرور غير متطابقتين." })
        .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: "راجع الحقول المظللة.", fieldErrors: fieldErrorsOf(parsed.error) };
  try {
    await hitLimit(`invite:ip:${await clientIp()}`, 20, 60 * 60, "محاولات كثيرة.");
    const viewer = await getViewer();
    await acceptInvite(token, { ...parsed.data, currentUserId: viewer?.id });
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    throw e;
  }
  redirect(existing ? "/admin/setup-2fa" : "/login?next=/admin/setup-2fa&joined=1");
}
