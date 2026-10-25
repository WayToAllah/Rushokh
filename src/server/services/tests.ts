import "server-only";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { accessibleLesson, advance, getStudentContext } from "./learning";
import { canAccessStage, locateTest } from "./progress-core";
import {
  buildQuestionOrder,
  checkEligibility,
  deadlineOf,
  gradeSubmission,
  isPastDeadline,
  revealDetails,
  type QItem,
  type SubmittedAnswers,
  type TestSettings,
} from "./tests-core";

export async function loadQuestions(testId: number): Promise<QItem[]> {
  const qs = await db
    .select()
    .from(s.questions)
    .where(and(eq(s.questions.testId, testId), isNull(s.questions.archivedAt)))
    .orderBy(asc(s.questions.position), asc(s.questions.id));
  if (!qs.length) return [];
  const opts = await db
    .select()
    .from(s.questionOptions)
    .where(
      inArray(
        s.questionOptions.questionId,
        qs.map((q) => q.id),
      ),
    )
    .orderBy(asc(s.questionOptions.position), asc(s.questionOptions.id));
  return qs.map((q) => ({
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    points: q.points,
    position: q.position,
    acceptedAnswers: q.acceptedAnswers ?? null,
    modelAnswer: q.modelAnswer,
    explanation: q.explanation,
    options: opts.filter((o) => o.questionId === q.id).map((o) => ({ id: o.id, text: o.text, isCorrect: o.isCorrect, position: o.position })),
  }));
}

async function testRow(testId: number) {
  const [t] = await db.select().from(s.tests).where(eq(s.tests.id, testId));
  return t ?? null;
}

const settingsOf = (t: typeof s.tests.$inferSelect): TestSettings => ({
  passPercent: t.passPercent,
  maxAttempts: t.maxAttempts,
  cooldownMinutes: t.cooldownMinutes,
  timeLimitMinutes: t.timeLimitMinutes,
  shuffleQuestions: t.shuffleQuestions,
  shuffleOptions: t.shuffleOptions,
  feedbackMode: t.feedbackMode,
});

/** Is the student allowed to access the test? (published, in an open stage, and if it's a lesson test, the lesson is accessible) */
async function accessibleTest(userId: string, testId: number) {
  const ctx = await getStudentContext(userId);
  const loc = locateTest(ctx.stages, testId);
  if (!loc) throw new UserError("الاختبار غير موجود أو لم يعد متاحًا.");
  if (!canAccessStage(ctx.stages, ctx.currentStageId, loc.stage.id)) throw new UserError("هذا الاختبار في مرحلة لم تُفتح لك بعد.");
  if (loc.lesson) await accessibleLesson(ctx, loc.lesson.id);
  const row = await testRow(testId);
  if (!row) throw new UserError("الاختبار غير موجود.");
  return { ctx, loc, row };
}

async function attemptsOf(userId: string, testId: number) {
  return db
    .select()
    .from(s.testAttempts)
    .where(and(eq(s.testAttempts.userId, userId), eq(s.testAttempts.testId, testId)))
    .orderBy(desc(s.testAttempts.startedAt));
}

/** The test's start page: its information, eligibility, and previous attempts */
export async function getTestOverview(userId: string, testId: number) {
  const { loc, row } = await accessibleTest(userId, testId);
  const attempts = await attemptsOf(userId, testId);
  const eligibility = checkEligibility(settingsOf(row), attempts, loc.test.questionCount);
  return {
    test: {
      id: row.id,
      title: row.title,
      instructions: row.instructions,
      passPercent: row.passPercent,
      maxAttempts: row.maxAttempts,
      cooldownMinutes: row.cooldownMinutes,
      timeLimitMinutes: row.timeLimitMinutes,
      questionCount: loc.test.questionCount,
    },
    place: {
      stage: loc.stage.title,
      subject: loc.subject.title,
      series: loc.series.title,
      seriesId: loc.series.id,
      lesson: loc.lesson ? { id: loc.lesson.id, title: loc.lesson.title } : null,
    },
    eligibility,
    passed: attempts.some((a) => a.status === "graded" && a.passed),
    attempts: attempts
      .filter((a) => a.status !== "in_progress")
      .map((a) => ({ id: a.id, status: a.status, score: a.score, passed: a.passed, submittedAt: a.submittedAt })),
  };
}

/** Starts a new attempt (or returns the in-progress one). The question order is fixed now */
export async function startAttempt(userId: string, testId: number): Promise<number> {
  const { loc, row } = await accessibleTest(userId, testId);
  const attempts = await attemptsOf(userId, testId);
  const open = attempts.find((a) => a.status === "in_progress");
  if (open) return open.id;
  const el = checkEligibility(settingsOf(row), attempts, loc.test.questionCount);
  if (!el.ok) throw new UserError(eligibilityMessage(el));
  const questions = await loadQuestions(testId);
  if (!questions.length) throw new UserError("هذا الاختبار لا يحتوي على أسئلة بعد.");
  const order = buildQuestionOrder(questions, row);
  try {
    const [created] = await db.insert(s.testAttempts).values({ userId, testId, questionOrder: order }).returning({ id: s.testAttempts.id });
    return created!.id;
  } catch (err) {
    // Two requests at the same moment: the unique index lets only one attempt through, and we return it
    const again = (await attemptsOf(userId, testId)).find((a) => a.status === "in_progress");
    if (again) return again.id;
    throw err;
  }
}

export function eligibilityMessage(el: Extract<ReturnType<typeof checkEligibility>, { ok: false }>): string {
  switch (el.reason) {
    case "pending_review":
      return "لديك محاولة سابقة قيد التصحيح. يمكنك المحاولة من جديد بعد صدور نتيجتها.";
    case "max_attempts":
      return "استنفدت عدد المحاولات المسموح بها لهذا الاختبار.";
    case "cooldown":
      return "يمكنك إعادة المحاولة بعد انتهاء فترة الانتظار.";
    case "no_questions":
      return "هذا الاختبار لا يحتوي على أسئلة بعد.";
  }
}

async function ownAttempt(userId: string, attemptId: number) {
  const [a] = await db
    .select()
    .from(s.testAttempts)
    .where(and(eq(s.testAttempts.id, attemptId), eq(s.testAttempts.userId, userId)));
  if (!a) throw new UserError("المحاولة غير موجودة.");
  return a;
}

/** The questions as the student sees them while solving: no correct answer or explanation */
export async function getAttemptForSolving(userId: string, attemptId: number) {
  const attempt = await ownAttempt(userId, attemptId);
  const { row } = await accessibleTest(userId, attempt.testId);
  if (attempt.status !== "in_progress") return { done: true as const, attemptId };
  if (isPastDeadline(attempt.startedAt, row.timeLimitMinutes)) {
    await submitAttempt(userId, attemptId, null);
    return { done: true as const, attemptId };
  }
  const questions = new Map((await loadQuestions(attempt.testId)).map((q) => [q.id, q]));
  const items = attempt.questionOrder
    .map(({ questionId, optionIds }) => {
      const q = questions.get(questionId);
      if (!q) return null;
      const optionById = new Map(q.options.map((o) => [o.id, o]));
      return {
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        points: q.points,
        options: optionIds.flatMap((id) => {
          const o = optionById.get(id);
          return o ? [{ id: o.id, text: o.text }] : [];
        }),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x != null);
  return {
    done: false as const,
    attemptId,
    test: { id: row.id, title: row.title, instructions: row.instructions, passPercent: row.passPercent },
    deadline: deadlineOf(attempt.startedAt, row.timeLimitMinutes),
    questions: items,
    draft: attempt.draft ?? {},
  };
}

function sanitizeAnswers(input: SubmittedAnswers | null | undefined, order: { questionId: number }[]): SubmittedAnswers {
  const allowed = new Set(order.map((o) => String(o.questionId)));
  const out: SubmittedAnswers = {};
  for (const [k, v] of Object.entries(input ?? {})) {
    if (!allowed.has(k) || !v || typeof v !== "object") continue;
    out[k] = {
      optionId: typeof v.optionId === "number" ? v.optionId : undefined,
      text: typeof v.text === "string" ? v.text.slice(0, 5000) : undefined,
    };
  }
  return out;
}

export async function saveDraft(userId: string, attemptId: number, answers: SubmittedAnswers) {
  const attempt = await ownAttempt(userId, attemptId);
  if (attempt.status !== "in_progress") throw new UserError("تم تسليم هذه المحاولة بالفعل.");
  await db
    .update(s.testAttempts)
    .set({ draft: sanitizeAnswers(answers, attempt.questionOrder) })
    .where(and(eq(s.testAttempts.id, attemptId), eq(s.testAttempts.status, "in_progress")));
}

/**
 * Submits the attempt. answers = null means "submit the saved draft" (when time runs out).
 * Submitting after the deadline accepts only what was saved before it ran out.
 */
export async function submitAttempt(userId: string, attemptId: number, answers: SubmittedAnswers | null) {
  const result = await db.transaction(async (tx) => {
    const [attempt] = await tx
      .select()
      .from(s.testAttempts)
      .where(and(eq(s.testAttempts.id, attemptId), eq(s.testAttempts.userId, userId)))
      .for("update");
    if (!attempt) throw new UserError("المحاولة غير موجودة.");
    if (attempt.status !== "in_progress") return { already: true as const, status: attempt.status };

    const [test] = await tx.select().from(s.tests).where(eq(s.tests.id, attempt.testId));
    if (!test) throw new UserError("الاختبار غير موجود.");
    const late = isPastDeadline(attempt.startedAt, test.timeLimitMinutes);
    const final = sanitizeAnswers(late || !answers ? attempt.draft : answers, attempt.questionOrder);
    const graded = gradeSubmission(await loadQuestions(attempt.testId), attempt.questionOrder, final, test.passPercent);

    if (graded.rows.length) {
      await tx.insert(s.attemptAnswers).values(
        graded.rows.map((r) => ({
          attemptId,
          questionId: r.questionId,
          optionId: r.optionId,
          textAnswer: r.textAnswer,
          questionSnapshot: r.questionSnapshot,
          answerSnapshot: r.answerSnapshot,
          isCorrect: r.isCorrect,
          pointsAwarded: r.pointsAwarded,
          maxPoints: r.maxPoints,
          gradedAt: r.isCorrect === null ? null : new Date(),
        })),
      );
    }
    const now = new Date();
    await tx
      .update(s.testAttempts)
      .set({
        status: graded.status,
        earnedPoints: graded.earned,
        totalPoints: graded.total,
        score: graded.score,
        passed: graded.passed,
        submittedAt: now,
        gradedAt: graded.status === "graded" ? now : null,
        draft: null,
      })
      .where(eq(s.testAttempts.id, attemptId));
    return { already: false as const, status: graded.status, score: graded.score, passed: graded.passed };
  });

  const completedStages = result.already ? [] : await advance(userId);
  return { ...result, attemptId, completedStages };
}

/** The attempt result. Details (what's right and what's wrong) only appear per the test's settings */
export async function getAttemptResult(userId: string, attemptId: number) {
  const attempt = await ownAttempt(userId, attemptId);
  const test = await testRow(attempt.testId);
  if (!test) throw new UserError("الاختبار غير موجود.");
  if (attempt.status === "in_progress") return { inProgress: true as const, testId: test.id };

  const everPassed = (await attemptsOf(userId, test.id)).some((a) => a.status === "graded" && a.passed);
  const reveal = revealDetails(test.feedbackMode, everPassed);
  const answers = await db.select().from(s.attemptAnswers).where(eq(s.attemptAnswers.attemptId, attemptId)).orderBy(asc(s.attemptAnswers.id));
  const questions = reveal ? new Map((await loadQuestions(test.id)).map((q) => [q.id, q])) : new Map<number, QItem>();
  const orderIndex = new Map(attempt.questionOrder.map((o, i) => [o.questionId, i]));
  answers.sort((a, b) => (orderIndex.get(a.questionId) ?? 0) - (orderIndex.get(b.questionId) ?? 0));

  return {
    inProgress: false as const,
    test: { id: test.id, title: test.title, passPercent: test.passPercent, lessonId: test.lessonId, seriesId: test.seriesId },
    attempt: {
      id: attempt.id,
      status: attempt.status,
      score: attempt.score,
      passed: attempt.passed,
      submittedAt: attempt.submittedAt,
      gradedAt: attempt.gradedAt,
    },
    reveal,
    items: answers.map((a) => {
      const q = questions.get(a.questionId);
      const isEssay = a.isCorrect === null || (!q ? false : q.type === "essay");
      return {
        question: a.questionSnapshot,
        yourAnswer: a.answerSnapshot,
        pending: a.isCorrect === null,
        maxPoints: a.maxPoints,
        // The grader's notes on essays always appear. Right/wrong and the correct answer only if allowed
        feedback: a.feedback,
        points: reveal || isEssay ? a.pointsAwarded : null,
        correct: reveal ? a.isCorrect : null,
        correctAnswer: reveal && q ? correctAnswerText(q) : null,
        explanation: reveal && q ? q.explanation : null,
      };
    }),
  };
}

function correctAnswerText(q: QItem): string | null {
  if (q.type === "mcq" || q.type === "true_false") return q.options.find((o) => o.isCorrect)?.text ?? null;
  if (q.type === "fill") return (q.acceptedAnswers ?? []).join(" / ") || null;
  return null;
}
