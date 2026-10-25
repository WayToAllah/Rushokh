import "server-only";
import { and, asc, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { audit } from "./audit";

type Actor = { id: string };

export async function testForEditing(testId: number) {
  const [row] = await db
    .select({ test: s.tests, seriesTitle: s.series.title, lessonTitle: s.lessons.title })
    .from(s.tests)
    .innerJoin(s.series, eq(s.series.id, s.tests.seriesId))
    .leftJoin(s.lessons, eq(s.lessons.id, s.tests.lessonId))
    .where(eq(s.tests.id, testId));
  if (!row) return null;
  const qs = await db
    .select()
    .from(s.questions)
    .where(and(eq(s.questions.testId, testId), isNull(s.questions.archivedAt)))
    .orderBy(asc(s.questions.position), asc(s.questions.id));
  const opts = qs.length
    ? await db
        .select()
        .from(s.questionOptions)
        .where(
          inArray(
            s.questionOptions.questionId,
            qs.map((q) => q.id),
          ),
        )
        .orderBy(asc(s.questionOptions.position), asc(s.questionOptions.id))
    : [];
  const [stats] = await db
    .select({
      attempts: sql<number>`count(*) filter (where ${s.testAttempts.status} <> 'in_progress')::int`,
      students: sql<number>`count(distinct ${s.testAttempts.userId})::int`,
      passRate: sql<
        number | null
      >`round(100.0 * count(*) filter (where ${s.testAttempts.passed}) / nullif(count(*) filter (where ${s.testAttempts.status} = 'graded'), 0))::int`,
      avgScore: sql<number | null>`round(avg(${s.testAttempts.score}) filter (where ${s.testAttempts.status} = 'graded'))::int`,
    })
    .from(s.testAttempts)
    .where(eq(s.testAttempts.testId, testId));
  // The share of correct answers per question: shows a hard question or a poorly worded one
  const perQuestion = qs.length
    ? await db
        .select({
          questionId: s.attemptAnswers.questionId,
          total: sql<number>`count(*)::int`,
          correct: sql<number>`count(*) filter (where ${s.attemptAnswers.isCorrect})::int`,
        })
        .from(s.attemptAnswers)
        .where(
          inArray(
            s.attemptAnswers.questionId,
            qs.map((q) => q.id),
          ),
        )
        .groupBy(s.attemptAnswers.questionId)
    : [];
  const pq = new Map(perQuestion.map((r) => [r.questionId, r]));
  return {
    ...row,
    stats: stats ?? { attempts: 0, students: 0, passRate: null, avgScore: null },
    questions: qs.map((q) => ({
      ...q,
      options: opts.filter((o) => o.questionId === q.id),
      answered: pq.get(q.id)?.total ?? 0,
      correctRate: pq.get(q.id)?.total ? Math.round((100 * pq.get(q.id)!.correct) / pq.get(q.id)!.total) : null,
    })),
  };
}

export type TestSettingsInput = {
  title: string;
  instructions: string | null;
  passPercent: number;
  maxAttempts: number | null;
  cooldownMinutes: number;
  timeLimitMinutes: number | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  feedbackMode: s.FeedbackMode;
};

export async function updateTestSettings(actor: Actor, testId: number, data: TestSettingsInput) {
  await db
    .update(s.tests)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(s.tests.id, testId));
  await audit(actor.id, "test.update", { type: "test", id: testId }, `عدّل إعدادات اختبار «${data.title}»`);
}

export type QuestionInput = {
  type: s.QuestionType;
  prompt: string;
  points: number;
  explanation: string | null;
  acceptedAnswers: string[] | null;
  modelAnswer: string | null;
  options: { id?: number; text: string; isCorrect: boolean }[];
};

/** Validating the question by its type before saving: clear messages instead of a broken question students can't answer */
export function validateQuestion(q: QuestionInput): QuestionInput {
  const prompt = q.prompt.trim();
  if (!prompt) throw new UserError("اكتب نص السؤال.");
  const base = { ...q, prompt, explanation: q.explanation?.trim() || null };
  if (q.type === "mcq") {
    const options = q.options.map((o) => ({ ...o, text: o.text.trim() })).filter((o) => o.text);
    if (options.length < 2) throw new UserError("أضف خيارين على الأقل.");
    if (options.filter((o) => o.isCorrect).length !== 1) throw new UserError("حدد إجابة صحيحة واحدة.");
    return { ...base, options, acceptedAnswers: null, modelAnswer: null };
  }
  if (q.type === "true_false") {
    const correctIsTrue = q.options.find((o) => o.isCorrect)?.text.trim() === "صح";
    return {
      ...base,
      acceptedAnswers: null,
      modelAnswer: null,
      options: [
        { id: q.options.find((o) => o.text.trim() === "صح")?.id, text: "صح", isCorrect: correctIsTrue },
        { id: q.options.find((o) => o.text.trim() === "خطأ")?.id, text: "خطأ", isCorrect: !correctIsTrue },
      ],
    };
  }
  if (q.type === "fill") {
    const accepted = (q.acceptedAnswers ?? []).map((a) => a.trim()).filter(Boolean);
    if (!accepted.length) throw new UserError("اكتب إجابة مقبولة واحدة على الأقل.");
    return { ...base, acceptedAnswers: accepted, modelAnswer: null, options: [] };
  }
  return { ...base, acceptedAnswers: null, modelAnswer: q.modelAnswer?.trim() || null, options: [] };
}

export async function addQuestion(actor: Actor, testId: number, input: QuestionInput) {
  const q = validateQuestion(input);
  const id = await db.transaction(async (tx) => {
    const [{ n }] = (await tx
      .select({ n: sql<number>`coalesce(max(${s.questions.position}), 0)::int + 1` })
      .from(s.questions)
      .where(eq(s.questions.testId, testId))) as [{ n: number }];
    const [row] = await tx
      .insert(s.questions)
      .values({
        testId,
        type: q.type,
        prompt: q.prompt,
        points: q.points,
        explanation: q.explanation,
        acceptedAnswers: q.acceptedAnswers,
        modelAnswer: q.modelAnswer,
        position: n,
      })
      .returning({ id: s.questions.id });
    if (q.options.length)
      await tx.insert(s.questionOptions).values(q.options.map((o, i) => ({ questionId: row!.id, text: o.text, isCorrect: o.isCorrect, position: i })));
    return row!.id;
  });
  await audit(actor.id, "test.question_add", { type: "test", id: testId }, "أضاف سؤالًا");
  return id;
}

/** Editing a question doesn't change past attempts: every answer keeps its own copy of the question and answer at the time */
export async function updateQuestion(actor: Actor, questionId: number, input: QuestionInput) {
  const q = validateQuestion(input);
  const [current] = await db.select({ testId: s.questions.testId }).from(s.questions).where(eq(s.questions.id, questionId));
  if (!current) throw new UserError("السؤال غير موجود.");
  await db.transaction(async (tx) => {
    await tx
      .update(s.questions)
      .set({
        type: q.type,
        prompt: q.prompt,
        points: q.points,
        explanation: q.explanation,
        acceptedAnswers: q.acceptedAnswers,
        modelAnswer: q.modelAnswer,
        updatedAt: new Date(),
      })
      .where(eq(s.questions.id, questionId));
    const keep = q.options.filter((o) => o.id).map((o) => o.id!);
    await tx
      .delete(s.questionOptions)
      .where(and(eq(s.questionOptions.questionId, questionId), keep.length ? notInArray(s.questionOptions.id, keep) : undefined));
    for (const [i, o] of q.options.entries()) {
      if (o.id)
        await tx
          .update(s.questionOptions)
          .set({ text: o.text, isCorrect: o.isCorrect, position: i })
          .where(and(eq(s.questionOptions.id, o.id), eq(s.questionOptions.questionId, questionId)));
      else await tx.insert(s.questionOptions).values({ questionId, text: o.text, isCorrect: o.isCorrect, position: i });
    }
  });
  await audit(actor.id, "test.question_update", { type: "test", id: current.testId }, "عدّل سؤالًا");
}

export async function archiveQuestion(actor: Actor, questionId: number) {
  const [q] = await db.select({ testId: s.questions.testId }).from(s.questions).where(eq(s.questions.id, questionId));
  if (!q) throw new UserError("السؤال غير موجود.");
  await db.update(s.questions).set({ archivedAt: new Date() }).where(eq(s.questions.id, questionId));
  await audit(actor.id, "test.question_remove", { type: "test", id: q.testId }, "حذف سؤالًا");
}

export async function moveQuestion(actor: Actor, questionId: number, dir: "up" | "down") {
  const [q] = await db.select({ testId: s.questions.testId }).from(s.questions).where(eq(s.questions.id, questionId));
  if (!q) throw new UserError("السؤال غير موجود.");
  await db.transaction(async (tx) => {
    const ids = (
      await tx
        .select({ id: s.questions.id })
        .from(s.questions)
        .where(and(eq(s.questions.testId, q.testId), isNull(s.questions.archivedAt)))
        .orderBy(asc(s.questions.position), asc(s.questions.id))
    ).map((r) => r.id);
    const i = ids.indexOf(questionId);
    const j = dir === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    for (const [k, id] of ids.entries())
      await tx
        .update(s.questions)
        .set({ position: k + 1 })
        .where(eq(s.questions.id, id));
  });
  void actor;
}
