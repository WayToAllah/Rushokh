/**
 * Builders for test data on the test database (rasokh_test). Each test file starts from a clean database via resetDb().
 */
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { sql } from "drizzle-orm";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";

export async function resetDb() {
  await db.execute(
    sql`truncate users, stages, subjects, settings, audit_logs, email_log, action_limits, rate_limits, announcements, staff_invitations, verifications restart identity cascade`,
  );
}

let pw: string | null = null;
export async function makeUser(opts: { role?: s.Role; email?: string; name?: string; verified?: boolean; stageId?: number | null; twoFactor?: boolean } = {}) {
  pw ??= await hashPassword("password123");
  const id = randomUUID().replace(/-/g, "");
  const email = opts.email ?? `${id.slice(0, 8)}@test.local`;
  await db.insert(s.users).values({ id, email, name: opts.name ?? "طالب تجريبي", role: opts.role ?? "student", emailVerified: opts.verified ?? true, twoFactorEnabled: opts.twoFactor ?? false });
  await db.insert(s.accounts).values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: pw });
  if ((opts.role ?? "student") === "student") await db.insert(s.studentProfiles).values({ userId: id, gender: "male", currentStageId: opts.stageId ?? null });
  return { id, email, role: opts.role ?? ("student" as s.Role) };
}

type LessonSpec = { title?: string; test?: QuestionSpec[]; status?: s.ContentStatus };
type QuestionSpec = { type: s.QuestionType; correct?: string; wrong?: string[]; accepted?: string[]; points?: number };

/** Builds a stage with one subject and one series: lessons (each optionally with a test), books, and a series test */
export async function makeStage(spec: { title: string; position: number; lessons?: LessonSpec[]; books?: number[]; seriesTest?: QuestionSpec[]; status?: s.ContentStatus }) {
  const [stage] = await db.insert(s.stages).values({ title: spec.title, position: spec.position, status: spec.status ?? "published" }).returning();
  const [subject] = await db.insert(s.subjects).values({ title: `قسم ${spec.title}` }).returning();
  const [link] = await db.insert(s.stageSubjects).values({ stageId: stage!.id, subjectId: subject!.id }).returning();
  const [series] = await db.insert(s.series).values({ stageSubjectId: link!.id, title: `سلسلة ${spec.title}`, status: "published" }).returning();
  const lessons: { id: number; testId: number | null }[] = [];
  for (const [i, l] of (spec.lessons ?? []).entries()) {
    const [row] = await db
      .insert(s.lessons)
      .values({ seriesId: series!.id, title: l.title ?? `درس ${i + 1}`, position: i + 1, status: l.status ?? "published" })
      .returning();
    const testId = l.test ? await makeTest(series!.id, row!.id, l.test) : null;
    lessons.push({ id: row!.id, testId });
  }
  const books: number[] = [];
  for (const pages of spec.books ?? []) {
    const [b] = await db.insert(s.books).values({ seriesId: series!.id, title: "كتاب", totalPages: pages, status: "published" }).returning();
    books.push(b!.id);
  }
  const seriesTestId = spec.seriesTest ? await makeTest(series!.id, null, spec.seriesTest) : null;
  return { stageId: stage!.id, seriesId: series!.id, lessons, books, seriesTestId };
}

export async function makeTest(seriesId: number, lessonId: number | null, questions: QuestionSpec[], settings: Partial<typeof s.tests.$inferInsert> = {}) {
  const [t] = await db
    .insert(s.tests)
    .values({ seriesId, lessonId, title: "اختبار", status: "published", shuffleQuestions: false, shuffleOptions: false, ...settings })
    .returning();
  for (const [i, q] of questions.entries()) {
    const [row] = await db
      .insert(s.questions)
      .values({ testId: t!.id, type: q.type, prompt: `سؤال ${i + 1}`, points: q.points ?? 1, acceptedAnswers: q.accepted ?? null, position: i + 1 })
      .returning();
    if (q.type === "mcq" || q.type === "true_false") {
      const opts = [q.correct ?? "صح", ...(q.wrong ?? ["خطأ"])];
      await db.insert(s.questionOptions).values(opts.map((text, j) => ({ questionId: row!.id, text, isCorrect: j === 0, position: j })));
    }
  }
  return t!.id;
}

/** Correct answers for a test (from the database) in the format submitAttempt expects */
export async function correctAnswers(testId: number) {
  const qs = await db.select().from(s.questions).where(sql`${s.questions.testId} = ${testId}`);
  const out: Record<string, { optionId?: number; text?: string }> = {};
  for (const q of qs) {
    if (q.type === "fill") out[q.id] = { text: q.acceptedAnswers?.[0] ?? "" };
    else if (q.type === "essay") out[q.id] = { text: "إجابة مقالية" };
    else {
      const [o] = await db.select().from(s.questionOptions).where(sql`${s.questionOptions.questionId} = ${q.id} and ${s.questionOptions.isCorrect}`);
      out[q.id] = { optionId: o!.id };
    }
  }
  return out;
}
