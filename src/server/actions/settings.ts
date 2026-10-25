"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { assertPermission } from "@/server/auth/session";
import { audit } from "@/server/services/audit";
import { setSetting } from "@/server/services/settings";
import { fieldErrorsOf, toFailure, type ActionResult } from "./run";

const schema = z.object({
  lessonWatchThreshold: z.coerce.number().int().min(0, "بين 0 و100.").max(100, "بين 0 و100."),
  certificateSignatory: z.string().trim().min(2, "اكتب جهة التوقيع.").max(80),
  contactEmail: z.union([z.literal(""), z.string().trim().email("بريد غير صحيح.")]),
  registrationOpen: z
    .string()
    .optional()
    .transform((v) => v === "on"),
  discussionFullNames: z
    .string()
    .optional()
    .transform((v) => v === "on"),
});

export async function saveSettingsAction(_: ActionResult<undefined> | null, form: FormData): Promise<ActionResult<undefined>> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: "راجع الحقول المظللة.", fieldErrors: fieldErrorsOf(parsed.error) };
  try {
    const v = await assertPermission("settings.manage");
    const d = parsed.data;
    await setSetting("lessonWatchThreshold", d.lessonWatchThreshold / 100, v.id);
    await setSetting("certificateSignatory", d.certificateSignatory, v.id);
    await setSetting("contactEmail", d.contactEmail, v.id);
    await setSetting("registrationOpen", d.registrationOpen, v.id);
    await setSetting("discussionFullNames", d.discussionFullNames, v.id);
    await audit(
      v.id,
      "settings.update",
      { type: "settings" },
      `عدّل إعدادات المنصة (التسجيل ${d.registrationOpen ? "مفتوح" : "مغلق"}، شرط المشاهدة ${d.lessonWatchThreshold}%)`,
    );
  } catch (e) {
    return toFailure(e);
  }
  refresh();
  return { ok: true, data: undefined, message: "تم حفظ الإعدادات." };
}
