"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { can } from "@/server/auth/permissions";
import { assertPermission } from "@/server/auth/session";
import * as comments from "@/server/services/comments";
import { audit } from "@/server/services/audit";
import { gradeAttempt } from "@/server/services/grading";
import { run } from "./run";

const id = z.coerce.number().int().positive();

export async function gradeAttemptAction(input: { attemptId: number; grades: { answerId: number; points: number; feedback?: string | null }[] }) {
  return run(
    z.object({
      attemptId: id,
      grades: z.array(z.object({ answerId: id, points: z.number().min(0).max(100), feedback: z.string().max(2000).nullable().optional() })).min(1),
    }),
    input,
    async (d) => {
      const v = await assertPermission("grading.review");
      const r = await gradeAttempt(v.id, d.attemptId, d.grades);
      refresh();
      return {
        data: { score: r.score, passed: r.passed },
        message: `تم التصحيح: ${r.score}% — ${r.passed ? "ناجح" : "لم يبلغ النجاح"}. وصل الطالب إشعار بالنتيجة.`,
      };
    },
  );
}

export async function staffReplyAction(input: { lessonId: number; parentId: number; body: string }) {
  return run(z.object({ lessonId: id, parentId: id, body: z.string().trim().min(1, "اكتب الرد.").max(3000) }), input, async (d) => {
    const v = await assertPermission("discussions.moderate");
    await comments.postComment({ id: v.id, role: v.role }, d.lessonId, d.body, d.parentId);
    refresh();
    return { data: undefined, message: "تم إرسال الرد، ووصل الطالب إشعار." };
  });
}

export async function hideCommentAction(input: { commentId: number }) {
  return run(z.object({ commentId: id }), input, async (d) => {
    const v = await assertPermission("discussions.moderate");
    const c = await comments.hideComment({ id: v.id, canModerate: can(v.role, "discussions.moderate") }, d.commentId);
    await audit(v.id, "discussion.hide", { type: "comment", id: d.commentId }, `أخفى مشاركة: «${c.body.slice(0, 80)}»`);
    refresh();
    return { data: undefined, message: "تم حذف المشاركة." };
  });
}

export async function pinCommentAction(input: { commentId: number; pinned: boolean }) {
  return run(z.object({ commentId: id, pinned: z.boolean() }), input, async (d) => {
    await assertPermission("discussions.moderate");
    await comments.setPinned(d.commentId, d.pinned);
    refresh();
    return { data: undefined, message: d.pinned ? "تم تثبيت المشاركة أعلى النقاش." : "تم إلغاء التثبيت." };
  });
}
