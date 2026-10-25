import { describe, expect, it } from "vitest";
import {
  canAccessStage,
  emptyState,
  planAdvance,
  resolveCurrentStage,
  seriesTally,
  stageStatuses,
  stageTally,
  type CStage,
  type StudentState,
} from "@/server/services/progress-core";

const test = (id: number, lessonId: number | null = null) => ({ id, title: `t${id}`, passPercent: 60, lessonId, questionCount: 3 });
const lesson = (id: number, tests: ReturnType<typeof test>[] = []) => ({ id, title: `l${id}`, position: id, videoUrl: null, durationSeconds: null, tests });
const book = (id: number, totalPages: number) => ({ id, title: `b${id}`, author: null, totalPages, fileUrl: null });

function stage(id: number, opts: { lessons?: ReturnType<typeof lesson>[]; books?: ReturnType<typeof book>[]; tests?: ReturnType<typeof test>[] } = {}): CStage {
  return {
    id,
    title: `s${id}`,
    description: null,
    position: id,
    subjects: [
      {
        stageSubjectId: id * 10,
        subjectId: 1,
        title: "فقه",
        icon: null,
        series: [{ id: id * 100, title: "سلسلة", description: null, playlistUrl: null, lessons: opts.lessons ?? [], books: opts.books ?? [], tests: opts.tests ?? [] }],
      },
    ],
  };
}

const state = (p: Partial<{ lessons: number[]; pages: [number, number][]; passed: number[] }>): StudentState => ({
  completedLessons: new Set(p.lessons ?? []),
  bookPages: new Map(p.pages ?? []),
  passedTests: new Set(p.passed ?? []),
  pendingTests: new Set(),
});

describe("stage tally", () => {
  const s = stage(1, { lessons: [lesson(1, [test(11, 1)]), lesson(2)], books: [book(5, 100)], tests: [test(20)] });

  it("an empty stage is never complete", () => {
    expect(stageTally(stage(9), emptyState())).toMatchObject({ percent: 0, complete: false });
  });

  it("a listened lesson isn't done until its tests are passed", () => {
    const t = stageTally(s, state({ lessons: [1, 2] }));
    expect(t.lessonsDone).toBe(1);
    expect(t.complete).toBe(false);
  });

  it("a partially read book counts as a fraction in the percentage, and the series test is a separate unit", () => {
    // 4 units: lesson 1 (not done), lesson 2 (done), book 50%, series test (not passed) = 1.5 / 4
    expect(stageTally(s, state({ lessons: [2], pages: [[5, 50]] })).percent).toBe(37);
  });

  it("everything done = 100% and complete", () => {
    const t = stageTally(s, state({ lessons: [1, 2], pages: [[5, 100]], passed: [11, 20] }));
    expect(t).toMatchObject({ percent: 100, complete: true, lessonsDone: 2, booksDone: 1, testsPassed: 2, testsTotal: 2 });
  });

  it("pages beyond the book's length don't exceed 100%", () => {
    expect(seriesTally(s.subjects[0]!.series[0]!, state({ pages: [[5, 900]] })).booksDone).toBe(1);
  });

  it("a book with zero pages counts as done", () => {
    expect(stageTally(stage(2, { books: [book(1, 0)] }), emptyState()).complete).toBe(true);
  });
});

describe("current stage and moving on", () => {
  const s1 = stage(1, { lessons: [lesson(1)] });
  const s2 = stage(2, { lessons: [lesson(2)] });
  const s3 = stage(3, { lessons: [lesson(3)] });
  const all = [s1, s2, s3];

  it("statuses: before the current is completed, after it is locked", () => {
    expect([...stageStatuses(all, 2).values()]).toEqual(["completed", "current", "locked"]);
  });

  it("a hidden stage moves the student to the first stage they have no certificate for, not back to the start", () => {
    expect(resolveCurrentStage([s1, s3], 2, new Set([1]))).toBe(3);
    expect(resolveCurrentStage([s1, s3], null, new Set())).toBe(1);
    expect(resolveCurrentStage([s1, s3], 2, new Set([1, 3]))).toBe(3);
  });

  it("completing several stages in a row moves them in one go", () => {
    const plan = planAdvance(all, 1, state({ lessons: [1, 2] }));
    expect(plan.completedNow.map((x) => x.id)).toEqual([1, 2]);
    expect(plan.newCurrentId).toBe(3);
  });

  it("the last stage stays current after it's completed", () => {
    const plan = planAdvance(all, 3, state({ lessons: [3] }));
    expect(plan.completedNow.map((x) => x.id)).toEqual([3]);
    expect(plan.newCurrentId).toBe(3);
  });

  it("access is only to the current stage and the ones before it", () => {
    expect(canAccessStage(all, 2, 1)).toBe(true);
    expect(canAccessStage(all, 2, 2)).toBe(true);
    expect(canAccessStage(all, 2, 3)).toBe(false);
    expect(canAccessStage(all, null, 1)).toBe(false);
  });
});
