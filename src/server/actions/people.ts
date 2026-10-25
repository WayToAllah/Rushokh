"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { assertPermission } from "@/server/auth/session";
import { ROLES } from "@/server/db/schema";
import * as staff from "@/server/services/staff";
import * as students from "@/server/services/students-admin";
import { run } from "./run";

const uid = z.string().min(10).max(64);

/* ---------------------------------- Students ---------------------------------- */

export async function suspendStudentAction(input: { userId: string; reason: string }) {
  return run(z.object({ userId: uid, reason: z.string().trim().max(300) }), input, async (d) => {
    const v = await assertPermission("students.manage");
    await students.suspendStudent(v, d.userId, d.reason);
    refresh();
    return { data: undefined, message: "تم إيقاف الحساب وتسجيل خروجه من كل الأجهزة." };
  });
}

export async function reactivateStudentAction(input: { userId: string }) {
  return run(z.object({ userId: uid }), input, async (d) => {
    const v = await assertPermission("students.manage");
    await students.reactivateStudent(v, d.userId);
    refresh();
    return { data: undefined, message: "تم إعادة تفعيل الحساب." };
  });
}

export async function sendPasswordResetAction(input: { userId: string }) {
  return run(z.object({ userId: uid }), input, async (d) => {
    const v = await assertPermission("students.manage");
    await students.sendPasswordReset(v, d.userId);
    return { data: undefined, message: "أُرسل رابط إعادة التعيين إلى بريد الطالب، وهو صالح 30 دقيقة." };
  });
}

export async function resendVerificationAdminAction(input: { userId: string }) {
  return run(z.object({ userId: uid }), input, async (d) => {
    const v = await assertPermission("students.manage");
    await students.resendVerification(v, d.userId);
    return { data: undefined, message: "أُعيد إرسال رابط التأكيد إلى بريد الطالب." };
  });
}

export async function markVerifiedAction(input: { userId: string }) {
  return run(z.object({ userId: uid }), input, async (d) => {
    const v = await assertPermission("students.manage");
    await students.markEmailVerified(v, d.userId);
    refresh();
    return { data: undefined, message: "تم تأكيد البريد يدويًا." };
  });
}

export async function revokeStudentSessionsAction(input: { userId: string }) {
  return run(z.object({ userId: uid }), input, async (d) => {
    const v = await assertPermission("students.manage");
    await students.revokeAllSessions(v, d.userId);
    refresh();
    return { data: undefined, message: "تم تسجيل خروج الطالب من كل الأجهزة." };
  });
}

export async function moveStudentAction(input: { userId: string; stageId: number; reset: boolean }) {
  return run(z.object({ userId: uid, stageId: z.number().int().positive(), reset: z.boolean() }), input, async (d) => {
    const v = await assertPermission("students.manage");
    await students.moveStudentToStage(v, d.userId, d.stageId, { reset: d.reset });
    refresh();
    return { data: undefined, message: "تم نقل الطالب." };
  });
}

/* ---------------------------------- Team ---------------------------------- */

export async function inviteStaffAction(input: { email: string; role: string }) {
  return run(z.object({ email: z.string().trim().email("اكتب بريدًا صحيحًا."), role: z.enum(ROLES) }), input, async (d) => {
    const v = await assertPermission("staff.manage");
    await staff.inviteStaff(v, d.email, d.role);
    refresh();
    return { data: undefined, message: `أُرسلت الدعوة إلى ${d.email}، وهي صالحة 7 أيام.` };
  });
}

export async function revokeInviteAction(input: { inviteId: string }) {
  return run(z.object({ inviteId: z.string().min(6).max(64) }), input, async (d) => {
    const v = await assertPermission("staff.manage");
    await staff.revokeInvite(v, d.inviteId);
    refresh();
    return { data: undefined, message: "تم إلغاء الدعوة." };
  });
}

export async function changeStaffRoleAction(input: { userId: string; role: string }) {
  return run(z.object({ userId: uid, role: z.enum(ROLES) }), input, async (d) => {
    const v = await assertPermission("staff.manage");
    await staff.changeStaffRole(v, d.userId, d.role);
    refresh();
    return { data: undefined, message: d.role === "student" ? "تمت إزالة العضو من الفريق." : "تم تغيير الدور." };
  });
}

export async function resetStaffTwoFactorAction(input: { userId: string }) {
  return run(z.object({ userId: uid }), input, async (d) => {
    const v = await assertPermission("staff.manage");
    await staff.resetStaffTwoFactor(v, d.userId);
    refresh();
    return { data: undefined, message: "تمت إعادة الضبط. سيُطلب من العضو تفعيل التحقق بخطوتين عند دخوله التالي." };
  });
}
