import "server-only";
import { and, asc, count, eq, inArray, isNull, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { cache } from "react";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import type { CBook, CLesson, CSeries, CStage, CSubject, CTest, StudentState } from "./progress-core";

/**
 * Loads the curriculum tree in a fixed number of queries (6) whatever its size.
 * includeDrafts: for admin preview. For the student: published and unarchived only, and a test only counts if it has questions.
 */
export async function loadCurriculum({ includeDrafts = false }: { includeDrafts?: boolean } = {}): Promise<CStage[]> {
  const visible = (t: { status: AnyPgColumn; archivedAt: AnyPgColumn }) =>
    includeDrafts ? isNull(t.archivedAt) : and(eq(t.status, "published"), isNull(t.archivedAt));

  const stageRows = await db
    .select({ id: s.stages.id, title: s.stages.title, description: s.stages.description, position: s.stages.position })
    .from(s.stages)
    .where(visible(s.stages))
    .orderBy(asc(s.stages.position), asc(s.stages.id));
  if (!stageRows.length) return [];

  const links = await db
    .select({
      id: s.stageSubjects.id,
      stageId: s.stageSubjects.stageId,
      subjectId: s.subjects.id,
      title: s.subjects.title,
      icon: s.subjects.icon,
    })
    .from(s.stageSubjects)
    .innerJoin(s.subjects, eq(s.subjects.id, s.stageSubjects.subjectId))
    .where(
      and(
        inArray(
          s.stageSubjects.stageId,
          stageRows.map((r) => r.id),
        ),
        isNull(s.stageSubjects.archivedAt),
        isNull(s.subjects.archivedAt),
      ),
    )
    .orderBy(asc(s.stageSubjects.position), asc(s.stageSubjects.id));

  const seriesRows = links.length
    ? await db
        .select({
          id: s.series.id,
          stageSubjectId: s.series.stageSubjectId,
          title: s.series.title,
          description: s.series.description,
          playlistUrl: s.series.playlistUrl,
        })
        .from(s.series)
        .where(
          and(
            inArray(
              s.series.stageSubjectId,
              links.map((l) => l.id),
            ),
            visible(s.series),
          ),
        )
        .orderBy(asc(s.series.position), asc(s.series.id))
    : [];
  const seriesIds = seriesRows.map((r) => r.id);

  const [lessonRows, bookRows, testRows] = seriesIds.length
    ? await Promise.all([
        db
          .select({
            id: s.lessons.id,
            seriesId: s.lessons.seriesId,
            title: s.lessons.title,
            position: s.lessons.position,
            videoUrl: s.lessons.videoUrl,
            durationSeconds: s.lessons.durationSeconds,
          })
          .from(s.lessons)
          .where(and(inArray(s.lessons.seriesId, seriesIds), visible(s.lessons)))
          .orderBy(asc(s.lessons.position), asc(s.lessons.id)),
        db
          .select({
            id: s.books.id,
            seriesId: s.books.seriesId,
            title: s.books.title,
            author: s.books.author,
            totalPages: s.books.totalPages,
            fileUrl: s.books.fileUrl,
          })
          .from(s.books)
          .where(and(inArray(s.books.seriesId, seriesIds), visible(s.books)))
          .orderBy(asc(s.books.position), asc(s.books.id)),
        db
          .select({
            id: s.tests.id,
            seriesId: s.tests.seriesId,
            lessonId: s.tests.lessonId,
            title: s.tests.title,
            passPercent: s.tests.passPercent,
            questionCount: count(s.questions.id),
          })
          .from(s.tests)
          .leftJoin(s.questions, and(eq(s.questions.testId, s.tests.id), isNull(s.questions.archivedAt)))
          .where(and(inArray(s.tests.seriesId, seriesIds), visible(s.tests)))
          .groupBy(s.tests.id)
          .orderBy(asc(s.tests.id)),
      ])
    : [[], [], []];

  const lessonIds = new Set(lessonRows.map((l) => l.id));
  const testsBySeries = new Map<number, CTest[]>();
  const testsByLesson = new Map<number, CTest[]>();
  for (const t of testRows) {
    // A test with no questions is impossible to pass, so it doesn't count (unless this is admin preview)
    if (!includeDrafts && t.questionCount === 0) continue;
    const item: CTest = { id: t.id, title: t.title, passPercent: t.passPercent, lessonId: t.lessonId, questionCount: t.questionCount };
    if (t.lessonId != null) {
      // A test on a hidden lesson is hidden with it
      if (!lessonIds.has(t.lessonId)) continue;
      push(testsByLesson, t.lessonId, item);
    } else push(testsBySeries, t.seriesId, item);
  }

  const lessonsBySeries = new Map<number, CLesson[]>();
  for (const l of lessonRows)
    push(lessonsBySeries, l.seriesId, {
      id: l.id,
      title: l.title,
      position: l.position,
      videoUrl: l.videoUrl,
      durationSeconds: l.durationSeconds,
      tests: testsByLesson.get(l.id) ?? [],
    });
  const booksBySeries = new Map<number, CBook[]>();
  for (const b of bookRows) push(booksBySeries, b.seriesId, { id: b.id, title: b.title, author: b.author, totalPages: b.totalPages, fileUrl: b.fileUrl });

  const seriesByLink = new Map<number, CSeries[]>();
  for (const se of seriesRows)
    push(seriesByLink, se.stageSubjectId, {
      id: se.id,
      title: se.title,
      description: se.description,
      playlistUrl: se.playlistUrl,
      lessons: lessonsBySeries.get(se.id) ?? [],
      books: booksBySeries.get(se.id) ?? [],
      tests: testsBySeries.get(se.id) ?? [],
    });

  const subjectsByStage = new Map<number, CSubject[]>();
  for (const l of links)
    push(subjectsByStage, l.stageId, { stageSubjectId: l.id, subjectId: l.subjectId, title: l.title, icon: l.icon, series: seriesByLink.get(l.id) ?? [] });

  return stageRows.map((st) => ({ ...st, subjects: subjectsByStage.get(st.id) ?? [] }));
}

function push<K, V>(m: Map<K, V[]>, k: K, v: V) {
  const arr = m.get(k);
  if (arr) arr.push(v);
  else m.set(k, [v]);
}

/** The published curriculum, once per request */
export const publishedCurriculum = cache(() => loadCurriculum());

/** The student's state in 3 queries */
export async function loadStudentState(userId: string): Promise<StudentState> {
  const [lessonsDone, pages, attempts] = await Promise.all([
    db
      .select({ lessonId: s.lessonProgress.lessonId })
      .from(s.lessonProgress)
      .where(and(eq(s.lessonProgress.userId, userId), sql`${s.lessonProgress.completedAt} is not null`)),
    db.select({ bookId: s.bookProgress.bookId, page: s.bookProgress.currentPage }).from(s.bookProgress).where(eq(s.bookProgress.userId, userId)),
    db
      .select({
        testId: s.testAttempts.testId,
        passed: sql<boolean>`bool_or(${s.testAttempts.passed} and ${s.testAttempts.status} = 'graded')`,
        pending: sql<boolean>`bool_or(${s.testAttempts.status} = 'pending_review')`,
      })
      .from(s.testAttempts)
      .where(eq(s.testAttempts.userId, userId))
      .groupBy(s.testAttempts.testId),
  ]);
  return {
    completedLessons: new Set(lessonsDone.map((r) => r.lessonId)),
    bookPages: new Map(pages.map((r) => [r.bookId, r.page])),
    passedTests: new Set(attempts.filter((a) => a.passed).map((a) => a.testId)),
    pendingTests: new Set(attempts.filter((a) => a.pending).map((a) => a.testId)),
  };
}
