/**
 * Progress engine: the only source of truth for "what the student has finished".
 * Pure functions (no database access) used by the student page, the admin reports and the stage transition,
 * so they can never disagree with each other. They're tested in tests/unit/progress.test.ts.
 */

export type CTest = { id: number; title: string; passPercent: number; lessonId: number | null; questionCount: number };
export type CLesson = {
  id: number;
  title: string;
  position: number;
  videoUrl: string | null;
  durationSeconds: number | null;
  tests: CTest[];
};
export type CBook = { id: number; title: string; author: string | null; totalPages: number; fileUrl: string | null };
export type CSeries = {
  id: number;
  title: string;
  description: string | null;
  playlistUrl: string | null;
  lessons: CLesson[];
  books: CBook[];
  /** Tests on the whole series (not on a specific lesson) */
  tests: CTest[];
};
export type CSubject = { stageSubjectId: number; subjectId: number; title: string; icon: string | null; series: CSeries[] };
export type CStage = { id: number; title: string; description: string | null; position: number; subjects: CSubject[] };

/** The student's state, reduced to what the engine needs */
export type StudentState = {
  completedLessons: ReadonlySet<number>;
  bookPages: ReadonlyMap<number, number>;
  passedTests: ReadonlySet<number>;
  pendingTests: ReadonlySet<number>;
};

export const emptyState = (): StudentState => ({
  completedLessons: new Set(),
  bookPages: new Map(),
  passedTests: new Set(),
  pendingTests: new Set(),
});

export type Tally = {
  lessonsDone: number;
  lessonsTotal: number;
  booksDone: number;
  booksTotal: number;
  testsPassed: number;
  testsTotal: number;
  /** Units completed (a partially read book counts as a fraction) out of the total, as an integer percentage rounded down */
  percent: number;
  /** All units are fully done, and there's at least one unit */
  complete: boolean;
};

const ZERO = { lessonsDone: 0, lessonsTotal: 0, booksDone: 0, booksTotal: 0, testsPassed: 0, testsTotal: 0, units: 0, earned: 0 };
type Acc = typeof ZERO;

export function isLessonDone(lesson: CLesson, st: StudentState): boolean {
  return st.completedLessons.has(lesson.id) && lesson.tests.every((t) => st.passedTests.has(t.id));
}

export function bookFraction(book: CBook, st: StudentState): number {
  if (book.totalPages <= 0) return 1;
  return Math.min(1, Math.max(0, (st.bookPages.get(book.id) ?? 0) / book.totalPages));
}

function accSeries(acc: Acc, se: CSeries, st: StudentState): Acc {
  const a = { ...acc };
  for (const l of se.lessons) {
    a.lessonsTotal++;
    a.units++;
    for (const t of l.tests) {
      a.testsTotal++;
      if (st.passedTests.has(t.id)) a.testsPassed++;
    }
    if (isLessonDone(l, st)) {
      a.lessonsDone++;
      a.earned++;
    }
  }
  for (const b of se.books) {
    a.booksTotal++;
    a.units++;
    const f = bookFraction(b, st);
    a.earned += f;
    if (f >= 1) a.booksDone++;
  }
  for (const t of se.tests) {
    a.testsTotal++;
    a.units++;
    if (st.passedTests.has(t.id)) {
      a.testsPassed++;
      a.earned++;
    }
  }
  return a;
}

function finish(a: Acc): Tally {
  const { units, earned, ...counts } = a;
  return {
    ...counts,
    percent: units ? Math.floor((earned / units) * 100 + 1e-9) : 0,
    complete: units > 0 && earned >= units - 1e-9,
  };
}

export const seriesTally = (se: CSeries, st: StudentState) => finish(accSeries(ZERO, se, st));
export const subjectTally = (su: CSubject, st: StudentState) => finish(su.series.reduce((a, se) => accSeries(a, se, st), ZERO));
export const stageTally = (stage: CStage, st: StudentState) => finish(stage.subjects.flatMap((su) => su.series).reduce((a, se) => accSeries(a, se, st), ZERO));

export type StageStatus = "completed" | "current" | "locked";

/**
 * Each stage's status for the student. Stages before the current one are "completed" (passed through them), the current is current,
 * and the rest are locked. currentStageId must be one of the stages (call resolveCurrentStage first).
 */
export function stageStatuses(stages: readonly CStage[], currentStageId: number | null): Map<number, StageStatus> {
  const idx = stages.findIndex((s) => s.id === currentStageId);
  return new Map(stages.map((s, i) => [s.id, i < idx ? "completed" : i === idx ? "current" : "locked"]));
}

/**
 * Determines the student's actual current stage:
 * - if their stage is still published, it stays
 * - otherwise (the stage was hidden or archived): the first published stage they don't have a certificate for, and if they have all, the last stage
 */
export function resolveCurrentStage(stages: readonly CStage[], currentStageId: number | null, completedStageIds: ReadonlySet<number>): number | null {
  if (!stages.length) return null;
  if (currentStageId != null && stages.some((s) => s.id === currentStageId)) return currentStageId;
  const firstOpen = stages.find((s) => !completedStageIds.has(s.id));
  return (firstOpen ?? stages[stages.length - 1]!).id;
}

/**
 * Starting from the current stage: which stages completed now, and where does the student end up.
 * Stops at the first incomplete stage. The last stage stays the student's stage even after completion.
 */
export function planAdvance(stages: readonly CStage[], currentStageId: number, st: StudentState) {
  const completedNow: CStage[] = [];
  let idx = stages.findIndex((s) => s.id === currentStageId);
  if (idx < 0) return { completedNow, newCurrentId: currentStageId };
  while (idx < stages.length) {
    const stage = stages[idx]!;
    if (!stageTally(stage, st).complete) break;
    completedNow.push(stage);
    if (idx === stages.length - 1) break;
    idx++;
  }
  return { completedNow, newCurrentId: stages[idx]!.id };
}

/** The first lesson the student hasn't finished in a stage (for "continue where you left off" when there's no recent lesson) */
export function nextLessonInStage(stage: CStage, st: StudentState): CLesson | null {
  for (const su of stage.subjects) for (const se of su.series) for (const l of se.lessons) if (!isLessonDone(l, st)) return l;
  return null;
}

export type RemainingTask =
  | { kind: "book"; id: number; title: string; seriesId: number; seriesTitle: string; percent: number }
  | { kind: "test"; id: number; title: string; seriesId: number; seriesTitle: string; pending: boolean };

/**
 * After the lessons: the first book not yet finished, or the first series test not yet passed, in curriculum order.
 * A test awaiting grading comes last, since the student can't do anything about it now.
 */
export function nextRemainingTask(stage: CStage, st: StudentState): RemainingTask | null {
  let awaiting: RemainingTask | null = null;
  for (const su of stage.subjects)
    for (const se of su.series) {
      for (const b of se.books) {
        const f = bookFraction(b, st);
        if (f < 1) return { kind: "book", id: b.id, title: b.title, seriesId: se.id, seriesTitle: se.title, percent: Math.floor(f * 100) };
      }
      for (const t of se.tests) {
        if (st.passedTests.has(t.id)) continue;
        const task = { kind: "test" as const, id: t.id, title: t.title, seriesId: se.id, seriesTitle: se.title, pending: st.pendingTests.has(t.id) };
        if (!task.pending) return task;
        awaiting ??= task;
      }
    }
  return awaiting;
}

/** Where an item belongs in the tree (to verify the student is allowed to access it) */
export function locateLesson(stages: readonly CStage[], lessonId: number) {
  for (const stage of stages)
    for (const subject of stage.subjects)
      for (const series of subject.series) {
        const index = series.lessons.findIndex((l) => l.id === lessonId);
        if (index >= 0) return { stage, subject, series, lesson: series.lessons[index]!, index };
      }
  return null;
}

export function locateTest(stages: readonly CStage[], testId: number) {
  for (const stage of stages)
    for (const subject of stage.subjects)
      for (const series of subject.series) {
        const t = series.tests.find((x) => x.id === testId) ?? series.lessons.flatMap((l) => l.tests).find((x) => x.id === testId);
        if (t) return { stage, subject, series, test: t, lesson: t.lessonId ? (series.lessons.find((l) => l.id === t.lessonId) ?? null) : null };
      }
  return null;
}

export function locateBook(stages: readonly CStage[], bookId: number) {
  for (const stage of stages)
    for (const subject of stage.subjects)
      for (const series of subject.series) {
        const book = series.books.find((b) => b.id === bookId);
        if (book) return { stage, subject, series, book };
      }
  return null;
}

export function locateSeries(stages: readonly CStage[], seriesId: number) {
  for (const stage of stages)
    for (const subject of stage.subjects) {
      const series = subject.series.find((s) => s.id === seriesId);
      if (series) return { stage, subject, series };
    }
  return null;
}

/** Can the student access this stage? (the current one or one before it) */
export function canAccessStage(stages: readonly CStage[], currentStageId: number | null, stageId: number): boolean {
  const cur = stages.findIndex((s) => s.id === currentStageId);
  const target = stages.findIndex((s) => s.id === stageId);
  return cur >= 0 && target >= 0 && target <= cur;
}
