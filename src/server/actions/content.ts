"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertPermission } from "@/server/auth/session";
import { CONTENT_STATUSES, FEEDBACK_MODES, QUESTION_TYPES } from "@/server/db/schema";
import * as content from "@/server/services/content-admin";
import * as testsAdmin from "@/server/services/tests-admin";
import { fieldErrorsOf, run, toFailure, type ActionResult } from "./run";

const id = z.coerce.number().int().positive();
const text = (label: string, max = 200) => z.string().trim().min(1, `${label} مطلوب.`).max(max, `${label} طويل جدًا.`);
const optional = (max = 2000) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => v || null);
const url = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => v || null)
  .refine((v) => {
    if (!v) return true;
    try {
      const u = new URL(v);
      return u.protocol === "https:" || u.protocol === "http:";
    } catch {
      return false;
    }
  }, "الرابط يجب أن يبدأ بـ https://");

export type FormState = ActionResult<{ id?: number }> | null;

/** Turns a form submission into an action: validation, permission, then the result for display */
async function formAction<S extends z.ZodType>(
  schema: S,
  form: FormData,
  permission: "content.manage" | "tests.manage",
  fn: (actor: { id: string }, data: z.infer<S>) => Promise<{ id?: number; message: string; redirectTo?: string }>,
): Promise<FormState> {
  const raw = Object.fromEntries([...form.keys()].map((k) => [k, form.getAll(k).length > 1 ? form.getAll(k) : form.get(k)]));
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "راجع الحقول المظللة.", fieldErrors: fieldErrorsOf(parsed.error) };
  let result: { id?: number; message: string; redirectTo?: string };
  try {
    const v = await assertPermission(permission);
    result = await fn(v, parsed.data);
  } catch (err) {
    return toFailure(err);
  }
  if (result.redirectTo) redirect(result.redirectTo as never);
  refresh();
  return { ok: true, data: { id: result.id }, message: result.message };
}

/* ---------- Stages and subjects ---------- */

const stageSchema = z.object({ id: id.optional(), title: text("اسم المرحلة", 100), description: optional(1000) });

export async function saveStageAction(_: FormState, form: FormData) {
  return formAction(stageSchema, form, "content.manage", async (a, d) => {
    if (d.id) {
      await content.updateStage(a, d.id, d);
      return { id: d.id, message: "تم حفظ المرحلة." };
    }
    const newId = await content.createStage(a, d);
    return { id: newId, message: "تم إنشاء المرحلة.", redirectTo: `/admin/content/stages/${newId}` };
  });
}

const subjectSchema = z.object({ id: id.optional(), title: text("اسم القسم", 80), description: optional(500) });

export async function saveSubjectAction(_: FormState, form: FormData) {
  return formAction(subjectSchema, form, "content.manage", async (a, d) => {
    if (d.id) {
      await content.updateSubject(a, d.id, d);
      return { id: d.id, message: "تم حفظ القسم." };
    }
    return { id: await content.createSubject(a, d), message: "تم إنشاء القسم." };
  });
}

export async function linkSubjectAction(_: FormState, form: FormData) {
  return formAction(z.object({ stageId: id, subjectId: id }), form, "content.manage", async (a, d) => {
    await content.linkSubject(a, d.stageId, d.subjectId);
    return { message: "تمت إضافة القسم للمرحلة." };
  });
}

export async function unlinkSubjectAction(input: { linkId: number }) {
  return run(z.object({ linkId: id }), input, async ({ linkId }) => {
    const a = await assertPermission("content.manage");
    await content.unlinkSubject(a, linkId);
    refresh();
    return undefined;
  });
}

/* ---------- Series, lessons and books ---------- */

const seriesSchema = z.object({
  id: id.optional(),
  stageSubjectId: id.optional(),
  title: text("اسم السلسلة", 150),
  description: optional(1500),
  playlistUrl: url,
});

export async function saveSeriesAction(_: FormState, form: FormData) {
  return formAction(seriesSchema, form, "content.manage", async (a, d) => {
    if (d.id) {
      await content.updateSeries(a, d.id, d);
      return { id: d.id, message: "تم حفظ السلسلة." };
    }
    if (!d.stageSubjectId) throw new Error("missing stageSubjectId");
    const newId = await content.createSeries(a, { ...d, stageSubjectId: d.stageSubjectId });
    return { id: newId, message: "تم إنشاء السلسلة.", redirectTo: `/admin/content/series/${newId}` };
  });
}

const lessonSchema = z.object({
  id: id.optional(),
  seriesId: id.optional(),
  title: text("عنوان الدرس", 150),
  videoUrl: url,
  durationMinutes: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : null))
    .refine((v) => v === null || (Number.isFinite(v) && v > 0 && v <= 600), "المدة بالدقائق بين 1 و600."),
  summary: optional(20000),
  summaryFileUrl: url,
});

export async function saveLessonAction(_: FormState, form: FormData) {
  return formAction(lessonSchema, form, "content.manage", async (a, d) => {
    const data = {
      title: d.title,
      videoUrl: d.videoUrl,
      durationSeconds: d.durationMinutes ? Math.round(d.durationMinutes * 60) : null,
      summary: d.summary,
      summaryFileUrl: d.summaryFileUrl,
    };
    if (d.id) {
      await content.updateLesson(a, d.id, data);
      return { id: d.id, message: "تم حفظ الدرس." };
    }
    if (!d.seriesId) throw new Error("missing seriesId");
    const newId = await content.createLesson(a, d.seriesId, data);
    return { id: newId, message: "تم إنشاء الدرس كمسودة.", redirectTo: `/admin/content/lessons/${newId}?created=1` };
  });
}

const bookSchema = z.object({
  id: id.optional(),
  seriesId: id.optional(),
  title: text("اسم الكتاب", 150),
  author: optional(120),
  fileUrl: url,
  totalPages: z.coerce.number({ message: "عدد الصفحات رقم." }).int().min(0).max(20000),
});

export async function saveBookAction(_: FormState, form: FormData) {
  return formAction(bookSchema, form, "content.manage", async (a, d) => {
    const data = { title: d.title, author: d.author, fileUrl: d.fileUrl, totalPages: d.totalPages };
    if (d.id) {
      await content.updateBook(a, d.id, data);
      return { id: d.id, message: "تم حفظ الكتاب." };
    }
    if (!d.seriesId) throw new Error("missing seriesId");
    return { id: await content.createBook(a, d.seriesId, data), message: "تمت إضافة الكتاب كمسودة. انشره ليظهر للطلاب." };
  });
}

/* ---------- Status, archiving and ordering (shared) ---------- */

const kind = z.enum(["stage", "series", "lesson", "book", "test"]);

export async function setStatusAction(input: { kind: content.Kind; id: number; status: (typeof CONTENT_STATUSES)[number] }) {
  return run(z.object({ kind, id, status: z.enum(CONTENT_STATUSES) }), input, async (d) => {
    const a = await assertPermission(d.kind === "test" ? "tests.manage" : "content.manage");
    await content.setStatus(a, d.kind, d.id, d.status);
    refresh();
    return { data: undefined, message: d.status === "published" ? "تم النشر، وأصبح ظاهرًا للطلاب." : "أصبح مسودة ولم يعد ظاهرًا للطلاب." };
  });
}

export async function archiveAction(input: { kind: content.Kind; id: number; redirectTo?: string }) {
  const res = await run(z.object({ kind, id, redirectTo: z.string().startsWith("/admin").optional() }), input, async (d) => {
    const a = await assertPermission(d.kind === "test" ? "tests.manage" : "content.manage");
    await content.archive(a, d.kind, d.id);
    return undefined;
  });
  if (res.ok && input.redirectTo) redirect(input.redirectTo as never);
  if (res.ok) refresh();
  return res;
}

export async function restoreAction(input: { kind: content.Kind; id: number }) {
  return run(z.object({ kind, id }), input, async (d) => {
    const a = await assertPermission("content.manage");
    await content.restore(a, d.kind, d.id);
    refresh();
    return undefined;
  });
}

export async function moveAction(input: { kind: "stage" | "series" | "lesson" | "book" | "link"; id: number; dir: "up" | "down" }) {
  return run(z.object({ kind: z.enum(["stage", "series", "lesson", "book", "link"]), id, dir: z.enum(["up", "down"]) }), input, async (d) => {
    const a = await assertPermission("content.manage");
    await content.move(a, d.kind, d.id, d.dir);
    refresh();
    return undefined;
  });
}

/* ---------- Tests ---------- */

export async function createTestAction(_: FormState, form: FormData) {
  return formAction(z.object({ seriesId: id, lessonId: id.optional(), title: text("عنوان الاختبار", 150) }), form, "tests.manage", async (a, d) => {
    const newId = await content.createTest(a, { seriesId: d.seriesId, lessonId: d.lessonId ?? null, title: d.title });
    return { id: newId, message: "تم إنشاء الاختبار.", redirectTo: `/admin/content/tests/${newId}` };
  });
}

const nullableInt = (min: number, max: number, label: string) =>
  z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : null))
    .refine((v) => v === null || (Number.isInteger(v) && v >= min && v <= max), `${label} بين ${min} و${max}.`);

const testSettingsSchema = z.object({
  id,
  title: text("عنوان الاختبار", 150),
  instructions: optional(3000),
  passPercent: z.coerce.number().int().min(1, "نسبة النجاح بين 1 و100.").max(100, "نسبة النجاح بين 1 و100."),
  maxAttempts: nullableInt(1, 100, "عدد المحاولات"),
  cooldownMinutes: z.coerce.number().int().min(0).max(10080, "فترة الانتظار حتى 7 أيام."),
  timeLimitMinutes: nullableInt(1, 600, "المدة"),
  shuffleQuestions: z
    .string()
    .optional()
    .transform((v) => v === "on"),
  shuffleOptions: z
    .string()
    .optional()
    .transform((v) => v === "on"),
  feedbackMode: z.enum(FEEDBACK_MODES),
});

export async function saveTestSettingsAction(_: FormState, form: FormData) {
  return formAction(testSettingsSchema, form, "tests.manage", async (a, d) => {
    const { id: testId, ...data } = d;
    await testsAdmin.updateTestSettings(a, testId, data);
    return { id: testId, message: "تم حفظ إعدادات الاختبار." };
  });
}

const questionSchema = z.object({
  type: z.enum(QUESTION_TYPES),
  prompt: z.string().max(3000),
  points: z.coerce.number().int().min(1, "الدرجة من 1 إلى 100.").max(100, "الدرجة من 1 إلى 100."),
  explanation: z.string().max(3000).nullable(),
  acceptedAnswers: z.array(z.string().max(300)).max(30).nullable(),
  modelAnswer: z.string().max(5000).nullable(),
  options: z.array(z.object({ id: z.number().int().positive().optional(), text: z.string().max(500), isCorrect: z.boolean() })).max(10),
});

export async function saveQuestionAction(input: { testId: number; questionId?: number; question: z.infer<typeof questionSchema> }) {
  return run(z.object({ testId: id, questionId: id.optional(), question: questionSchema }), input, async (d) => {
    const a = await assertPermission("tests.manage");
    if (d.questionId) await testsAdmin.updateQuestion(a, d.questionId, d.question);
    else await testsAdmin.addQuestion(a, d.testId, d.question);
    refresh();
    return { data: undefined, message: d.questionId ? "تم حفظ السؤال." : "تمت إضافة السؤال." };
  });
}

export async function archiveQuestionAction(input: { questionId: number }) {
  return run(z.object({ questionId: id }), input, async (d) => {
    const a = await assertPermission("tests.manage");
    await testsAdmin.archiveQuestion(a, d.questionId);
    refresh();
    return undefined;
  });
}

export async function moveQuestionAction(input: { questionId: number; dir: "up" | "down" }) {
  return run(z.object({ questionId: id, dir: z.enum(["up", "down"]) }), input, async (d) => {
    const a = await assertPermission("tests.manage");
    await testsAdmin.moveQuestion(a, d.questionId, d.dir);
    refresh();
    return undefined;
  });
}
