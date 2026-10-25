import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import { sendEmailQuietly } from "@/server/email/send";
import { env } from "@/server/env";
import { UserError } from "@/server/errors";
import { audit } from "./audit";
import { advance } from "./learning";
import { notify, wantsEmail } from "./notifications";
import { finalizeAfterReview } from "./tests-core";

/** The grading queue: oldest first, so no student waits longer than others */
export async function reviewQueue() {
  const attempts = await db
    .select({
      id: s.testAttempts.id,
      submittedAt: s.testAttempts.submittedAt,
      studentId: s.users.id,
      studentName: s.users.name,
      testId: s.tests.id,
      testTitle: s.tests.title,
      passPercent: s.tests.passPercent,
      seriesTitle: s.series.title,
    })
    .from(s.testAttempts)
    .innerJoin(s.users, eq(s.users.id, s.testAttempts.userId))
    .innerJoin(s.tests, eq(s.tests.id, s.testAttempts.testId))
    .innerJoin(s.series, eq(s.series.id, s.tests.seriesId))
    .where(eq(s.testAttempts.status, "pending_review"))
    .orderBy(asc(s.testAttempts.submittedAt));
  if (!attempts.length) return [];

  const answers = await db
    .select({
      id: s.attemptAnswers.id,
      attemptId: s.attemptAnswers.attemptId,
      question: s.attemptAnswers.questionSnapshot,
      answer: s.attemptAnswers.answerSnapshot,
      isCorrect: s.attemptAnswers.isCorrect,
      points: s.attemptAnswers.pointsAwarded,
      maxPoints: s.attemptAnswers.maxPoints,
      modelAnswer: s.questions.modelAnswer,
    })
    .from(s.attemptAnswers)
    .innerJoin(s.questions, eq(s.questions.id, s.attemptAnswers.questionId))
    .where(
      inArray(
        s.attemptAnswers.attemptId,
        attempts.map((a) => a.id),
      ),
    )
    .orderBy(asc(s.attemptAnswers.id));

  return attempts.map((a) => {
    const mine = answers.filter((x) => x.attemptId === a.id);
    const auto = mine.filter((x) => x.isCorrect !== null);
    return {
      ...a,
      autoEarned: auto.reduce((n, x) => n + (x.points ?? 0), 0),
      autoTotal: auto.reduce((n, x) => n + x.maxPoints, 0),
      essays: mine
        .filter((x) => x.isCorrect === null)
        .map((x) => ({ answerId: x.id, question: x.question, answer: x.answer, maxPoints: x.maxPoints, modelAnswer: x.modelAnswer })),
    };
  });
}

export async function pendingReviewCount() {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(s.testAttempts)
    .where(eq(s.testAttempts.status, "pending_review"));
  return r?.n ?? 0;
}

export type EssayGrade = { answerId: number; points: number; feedback?: string | null };

/** Grading an attempt's essay questions. All essays in the attempt must be graded together */
export async function gradeAttempt(graderId: string, attemptId: number, grades: EssayGrade[]) {
  const outcome = await db.transaction(async (tx) => {
    const [attempt] = await tx.select().from(s.testAttempts).where(eq(s.testAttempts.id, attemptId)).for("update");
    if (!attempt) throw new UserError("المحاولة غير موجودة.");
    if (attempt.status !== "pending_review") throw new UserError("تم تصحيح هذه المحاولة بالفعل.");
    const [test] = await tx.select().from(s.tests).where(eq(s.tests.id, attempt.testId));
    if (!test) throw new UserError("الاختبار غير موجود.");

    const rows = await tx.select().from(s.attemptAnswers).where(eq(s.attemptAnswers.attemptId, attemptId));
    const pending = rows.filter((r) => r.isCorrect === null);
    const byId = new Map(grades.map((g) => [g.answerId, g]));
    for (const p of pending) {
      const g = byId.get(p.id);
      if (!g) throw new UserError("ضع درجة لكل الأسئلة المقالية في المحاولة.");
      if (!Number.isFinite(g.points) || g.points < 0 || g.points > p.maxPoints) throw new UserError(`الدرجة يجب أن تكون بين 0 و${p.maxPoints}.`);
    }

    const now = new Date();
    for (const p of pending) {
      const g = byId.get(p.id)!;
      const pts = Math.round(g.points * 2) / 2;
      await tx
        .update(s.attemptAnswers)
        .set({ pointsAwarded: pts, isCorrect: pts >= p.maxPoints, feedback: g.feedback?.trim().slice(0, 2000) || null, gradedAt: now })
        .where(eq(s.attemptAnswers.id, p.id));
      p.pointsAwarded = pts;
    }
    const fin = finalizeAfterReview(rows, test.passPercent);
    await tx
      .update(s.testAttempts)
      .set({ status: "graded", earnedPoints: fin.earned, totalPoints: fin.total, score: fin.score, passed: fin.passed, gradedAt: now, gradedById: graderId })
      .where(eq(s.testAttempts.id, attemptId));
    return { studentId: attempt.userId, test, ...fin };
  });

  const href = `/learn/results/${attemptId}`;
  await notify(outcome.studentId, { type: "essay_graded", title: `صدرت نتيجة «${outcome.test.title}»`, body: `درجتك ${outcome.score}%`, href });
  const [student] = await db
    .select({ email: s.users.email, name: s.users.name })
    .from(s.users)
    .where(and(eq(s.users.id, outcome.studentId)));
  if (student && (await wantsEmail(outcome.studentId))) {
    void sendEmailQuietly(student.email, "essayGraded", { name: student.name, testTitle: outcome.test.title, url: new URL(href, env.APP_URL).toString() });
  }
  await audit(graderId, "attempt.grade", { type: "test_attempt", id: attemptId }, `صحح محاولة في «${outcome.test.title}» بدرجة ${outcome.score}%`);
  await advance(outcome.studentId);
  return outcome;
}
