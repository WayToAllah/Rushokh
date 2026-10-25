import "server-only";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import { getStudentContext, type StudentContext } from "./learning";
import {
  bookFraction,
  canAccessStage,
  isLessonDone,
  locateLesson,
  locateSeries,
  nextLessonInStage,
  nextRemainingTask,
  seriesTally,
  stageStatuses,
  stageTally,
  subjectTally,
  type CStage,
} from "./progress-core";

/** Read models for the student pages: everything is computed from one context (the curriculum + the student's state) */

export function stageChain(ctx: StudentContext) {
  const statuses = stageStatuses(ctx.stages, ctx.currentStageId);
  const certified = new Set(ctx.certificates.map((c) => c.stageId));
  return ctx.stages.map((st) => {
    const status = statuses.get(st.id)!;
    return {
      id: st.id,
      title: st.title,
      status,
      certified: certified.has(st.id),
      percent: status === "locked" ? 0 : stageTally(st, ctx.state).percent,
    };
  });
}

export async function dashboard(userId: string) {
  const ctx = await getStudentContext(userId);
  const current = ctx.stages.find((s) => s.id === ctx.currentStageId) ?? null;

  // Continue: the last lesson opened if it's still available and unfinished, otherwise the first unfinished lesson in the current stage
  let resume: { lessonId: number; title: string; seriesTitle: string; subjectTitle: string; started: boolean } | null = null;
  const last = ctx.profile.lastLessonId ? locateLesson(ctx.stages, ctx.profile.lastLessonId) : null;
  if (last && canAccessStage(ctx.stages, ctx.currentStageId, last.stage.id) && !isLessonDone(last.lesson, ctx.state)) {
    resume = { lessonId: last.lesson.id, title: last.lesson.title, seriesTitle: last.series.title, subjectTitle: last.subject.title, started: true };
  } else if (current) {
    const next = nextLessonInStage(current, ctx.state);
    const loc = next ? locateLesson(ctx.stages, next.id) : null;
    if (loc)
      resume = {
        lessonId: loc.lesson.id,
        title: loc.lesson.title,
        seriesTitle: loc.series.title,
        subjectTitle: loc.subject.title,
        started: ctx.state.completedLessons.size > 0,
      };
  }

  const [pending] = await db
    .select({ n: count() })
    .from(s.testAttempts)
    .where(and(eq(s.testAttempts.userId, userId), eq(s.testAttempts.status, "pending_review")));

  return {
    chain: stageChain(ctx),
    current: current
      ? { id: current.id, title: current.title, description: current.description, tally: stageTally(current, ctx.state), subjects: subjectRows(current, ctx) }
      : null,
    resume,
    // When every lesson is done but the stage isn't: the next specific task (a book or a final test)
    remaining: !resume && current ? nextRemainingTask(current, ctx.state) : null,
    finishedAll: !!current && stageTally(current, ctx.state).complete && ctx.stages[ctx.stages.length - 1]?.id === current.id,
    pendingReviews: pending?.n ?? 0,
    certificates: ctx.certificates.length,
  };
}

function subjectRows(stage: CStage, ctx: StudentContext) {
  return stage.subjects.map((su) => ({
    id: su.subjectId,
    stageSubjectId: su.stageSubjectId,
    title: su.title,
    tally: subjectTally(su, ctx.state),
    series: su.series.map((se) => ({ id: se.id, title: se.title, tally: seriesTally(se, ctx.state) })),
  }));
}

/** The curriculum page: all open stages with their subjects and series. Locked stages appear with their title only */
export async function curriculumOverview(userId: string) {
  const ctx = await getStudentContext(userId);
  const statuses = stageStatuses(ctx.stages, ctx.currentStageId);
  return {
    chain: stageChain(ctx),
    stages: ctx.stages.map((st) => {
      const status = statuses.get(st.id)!;
      return {
        id: st.id,
        title: st.title,
        description: st.description,
        status,
        tally: status === "locked" ? null : stageTally(st, ctx.state),
        subjects: status === "locked" ? [] : subjectRows(st, ctx),
      };
    }),
  };
}

export async function seriesPage(userId: string, seriesId: number) {
  const ctx = await getStudentContext(userId);
  const loc = locateSeries(ctx.stages, seriesId);
  if (!loc || !canAccessStage(ctx.stages, ctx.currentStageId, loc.stage.id)) return null;
  const { stage, subject, series } = loc;
  const testIds = [...series.tests.map((t) => t.id), ...series.lessons.flatMap((l) => l.tests.map((t) => t.id))];
  const lastScores = await lastScoresOf(userId, testIds);
  const testView = (t: { id: number; title: string; passPercent: number; questionCount: number }) => ({
    ...t,
    passed: ctx.state.passedTests.has(t.id),
    pending: ctx.state.pendingTests.has(t.id),
    lastScore: lastScores.get(t.id) ?? null,
  });
  return {
    stage: { id: stage.id, title: stage.title },
    subject: { title: subject.title },
    series: { id: series.id, title: series.title, description: series.description, playlistUrl: series.playlistUrl },
    tally: seriesTally(series, ctx.state),
    lessons: series.lessons.map((l, i) => ({
      id: l.id,
      number: i + 1,
      title: l.title,
      durationSeconds: l.durationSeconds,
      listened: ctx.state.completedLessons.has(l.id),
      done: isLessonDone(l, ctx.state),
      tests: l.tests.map(testView),
    })),
    books: series.books.map((b) => ({ ...b, currentPage: ctx.state.bookPages.get(b.id) ?? 0, done: bookFraction(b, ctx.state) >= 1 })),
    tests: series.tests.map(testView),
  };
}

async function lastScoresOf(userId: string, testIds: number[]) {
  if (!testIds.length) return new Map<number, number>();
  const rows = await db
    .select({ testId: s.testAttempts.testId, score: s.testAttempts.score, status: s.testAttempts.status })
    .from(s.testAttempts)
    .where(and(eq(s.testAttempts.userId, userId), inArray(s.testAttempts.testId, testIds), eq(s.testAttempts.status, "graded")))
    .orderBy(desc(s.testAttempts.submittedAt));
  const m = new Map<number, number>();
  for (const r of rows) if (!m.has(r.testId) && r.score != null) m.set(r.testId, r.score);
  return m;
}

export async function lessonPage(userId: string, lessonId: number) {
  const ctx = await getStudentContext(userId);
  const loc = locateLesson(ctx.stages, lessonId);
  if (!loc) return { status: "missing" as const };
  if (!canAccessStage(ctx.stages, ctx.currentStageId, loc.stage.id)) return { status: "locked" as const, stageTitle: loc.stage.title };
  const [detail] = await db.select({ summary: s.lessons.summary, summaryFileUrl: s.lessons.summaryFileUrl }).from(s.lessons).where(eq(s.lessons.id, lessonId));
  const [progress] = await db
    .select()
    .from(s.lessonProgress)
    .where(and(eq(s.lessonProgress.userId, userId), eq(s.lessonProgress.lessonId, lessonId)));
  const lastScores = await lastScoresOf(
    userId,
    loc.lesson.tests.map((t) => t.id),
  );
  const { series } = loc;
  return {
    status: "ok" as const,
    stage: { id: loc.stage.id, title: loc.stage.title },
    subject: { title: loc.subject.title },
    series: { id: series.id, title: series.title },
    lesson: {
      id: loc.lesson.id,
      title: loc.lesson.title,
      videoUrl: loc.lesson.videoUrl,
      durationSeconds: loc.lesson.durationSeconds,
      number: loc.index + 1,
      count: series.lessons.length,
      summary: detail?.summary ?? null,
      summaryFileUrl: detail?.summaryFileUrl ?? null,
    },
    listened: ctx.state.completedLessons.has(lessonId),
    done: isLessonDone(loc.lesson, ctx.state),
    watchedSeconds: progress?.watchedSeconds ?? 0,
    resumeAt: progress?.lastPositionSeconds ?? 0,
    tests: loc.lesson.tests.map((t) => ({
      ...t,
      passed: ctx.state.passedTests.has(t.id),
      pending: ctx.state.pendingTests.has(t.id),
      lastScore: lastScores.get(t.id) ?? null,
    })),
    books: series.books.filter((b) => b.fileUrl).map((b) => ({ id: b.id, title: b.title, fileUrl: b.fileUrl! })),
    prev: loc.index > 0 ? { id: series.lessons[loc.index - 1]!.id, title: series.lessons[loc.index - 1]!.title } : null,
    next: loc.index < series.lessons.length - 1 ? { id: series.lessons[loc.index + 1]!.id, title: series.lessons[loc.index + 1]!.title } : null,
  };
}
