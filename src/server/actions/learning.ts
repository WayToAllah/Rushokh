"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertStudent, assertViewer } from "@/server/auth/session";
import { can } from "@/server/auth/permissions";
import * as comments from "@/server/services/comments";
import * as learning from "@/server/services/learning";
import { markAllRead } from "@/server/services/notifications";
import * as tests from "@/server/services/tests";
import { run, type ActionResult } from "./run";

const id = z.coerce.number().int().positive();

/* ----------------------------- Lessons and books ----------------------------- */

export async function setLessonCompletedAction(input: { lessonId: number; completed: boolean }): Promise<ActionResult<{ completedStages: string[] }>> {
  return run(z.object({ lessonId: id, completed: z.boolean() }), input, async ({ lessonId, completed }) => {
    const v = await assertStudent();
    const completedStages = await learning.setLessonCompleted(v.id, lessonId, completed);
    refresh();
    return { completedStages };
  });
}

export async function recordWatchAction(input: { lessonId: number; position: number; duration: number | null }): Promise<ActionResult<undefined>> {
  return run(z.object({ lessonId: id, position: z.number().min(0).max(86400), duration: z.number().min(0).max(86400).nullable() }), input, async (d) => {
    const v = await assertStudent();
    await learning.recordWatch(v.id, d.lessonId, d.position, d.duration);
    return undefined;
  });
}

export async function setBookPageAction(input: { bookId: number; page: number }): Promise<ActionResult<{ page: number; completedStages: string[] }>> {
  return run(z.object({ bookId: id, page: z.coerce.number().int().min(0).max(100000) }), input, async ({ bookId, page }) => {
    const v = await assertStudent();
    const r = await learning.setBookPage(v.id, bookId, page);
    refresh();
    return r;
  });
}

export async function saveNoteAction(input: { lessonId: number; body: string }): Promise<ActionResult<{ savedAt: Date | null }>> {
  return run(z.object({ lessonId: id, body: z.string().max(20000) }), input, async ({ lessonId, body }) => {
    const v = await assertStudent();
    return { savedAt: await learning.saveNote(v.id, lessonId, body) };
  });
}

/* ----------------------------- Discussion ----------------------------- */

export async function postCommentAction(input: { lessonId: number; body: string; parentId?: number | null }): Promise<ActionResult<{ id: number }>> {
  return run(z.object({ lessonId: id, body: z.string().max(3000), parentId: id.nullable().optional() }), input, async (d) => {
    const v = await assertViewer();
    const cid = await comments.postComment({ id: v.id, role: v.role }, d.lessonId, d.body, d.parentId ?? null);
    refresh();
    return { id: cid };
  });
}

export async function deleteCommentAction(input: { commentId: number }): Promise<ActionResult<undefined>> {
  return run(z.object({ commentId: id }), input, async ({ commentId }) => {
    const v = await assertViewer();
    await comments.hideComment({ id: v.id, canModerate: can(v.role, "discussions.moderate") }, commentId);
    refresh();
    return undefined;
  });
}

/* ----------------------------- Tests ----------------------------- */

export async function startAttemptAction(input: { testId: number }): Promise<ActionResult<{ attemptId: number }>> {
  const res = await run(z.object({ testId: id }), input, async ({ testId }) => {
    const v = await assertStudent();
    return { attemptId: await tests.startAttempt(v.id, testId) };
  });
  if (res.ok) redirect(`/learn/attempts/${res.data.attemptId}`);
  return res;
}

const answers = z.record(z.string(), z.object({ optionId: z.number().int().nullable().optional(), text: z.string().max(5000).nullable().optional() }));

export async function saveDraftAction(input: { attemptId: number; answers: z.infer<typeof answers> }): Promise<ActionResult<undefined>> {
  return run(z.object({ attemptId: id, answers }), input, async (d) => {
    const v = await assertStudent();
    await tests.saveDraft(v.id, d.attemptId, d.answers);
    return undefined;
  });
}

export async function submitAttemptAction(input: {
  attemptId: number;
  answers: z.infer<typeof answers>;
}): Promise<ActionResult<{ completedStages: string[] }>> {
  const res = await run(z.object({ attemptId: id, answers }), input, async (d) => {
    const v = await assertStudent();
    const r = await tests.submitAttempt(v.id, d.attemptId, d.answers);
    return { completedStages: r.completedStages };
  });
  if (res.ok) {
    const done = res.data.completedStages.length ? `?completed=${encodeURIComponent(res.data.completedStages.join("،"))}` : "";
    redirect(`/learn/results/${input.attemptId}${done}`);
  }
  return res;
}

/* ----------------------------- Notifications ----------------------------- */

export async function markNotificationsReadAction(): Promise<ActionResult<undefined>> {
  return run(z.object({}), {}, async () => {
    const v = await assertViewer();
    await markAllRead(v.id);
    refresh();
    return undefined;
  });
}
