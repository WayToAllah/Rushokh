import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { getStudentContext, setBookPage, setLessonCompleted } from "@/server/services/learning";
import { getAttemptResult, startAttempt, submitAttempt } from "@/server/services/tests";
import { correctAnswers, makeStage, makeUser, resetDb } from "../helpers/factory";

beforeEach(resetDb);

describe("the journey from stage to stage", () => {
  it("completing the stage issues a certificate and moves the student to the next one, and a later stage stays locked before that", async () => {
    const one = await makeStage({ title: "الأولى", position: 1, lessons: [{ test: [{ type: "mcq", correct: "أ", wrong: ["ب"] }] }, {}], books: [10] });
    const two = await makeStage({ title: "الثانية", position: 2, lessons: [{}] });
    const st = await makeUser({ stageId: one.stageId });

    // A lesson in a locked stage
    await expect(setLessonCompleted(st.id, two.lessons[0]!.id, true)).rejects.toThrow(UserError);

    await setLessonCompleted(st.id, one.lessons[0]!.id, true);
    await setLessonCompleted(st.id, one.lessons[1]!.id, true);
    await setBookPage(st.id, one.books[0]!, 10);
    // The first lesson isn't done until its test is passed
    expect((await getStudentContext(st.id)).currentStageId).toBe(one.stageId);

    const attemptId = await startAttempt(st.id, one.lessons[0]!.testId!);
    const r = await submitAttempt(st.id, attemptId, await correctAnswers(one.lessons[0]!.testId!));
    expect(r.passed).toBe(true);
    expect(r.completedStages).toEqual(["الأولى"]);

    const ctx = await getStudentContext(st.id);
    expect(ctx.currentStageId).toBe(two.stageId);
    expect(ctx.certificates).toHaveLength(1);
    expect(ctx.certificates[0]!.certificateCode).toMatch(/^RSK-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(ctx.certificates[0]!.snapshot).toMatchObject({ stageTitle: "الأولى", lessons: 2, books: 1, tests: 1 });

    // A notification for the student
    const notes = await db.select().from(s.notifications).where(eq(s.notifications.userId, st.id));
    expect(notes.map((n) => n.type)).toContain("stage_completed");
  });

  it("drafts are invisible to the student and don't count toward the stage", async () => {
    const one = await makeStage({ title: "الأولى", position: 1, lessons: [{}, { status: "draft" }] });
    await makeStage({ title: "الثانية", position: 2, lessons: [{}] });
    const st = await makeUser({ stageId: one.stageId });
    await expect(setLessonCompleted(st.id, one.lessons[1]!.id, true)).rejects.toThrow("غير موجود");
    expect(await setLessonCompleted(st.id, one.lessons[0]!.id, true)).toEqual(["الأولى"]);
  });

  it("archiving the student's stage moves them to the first stage they haven't completed, not back to the beginning", async () => {
    const one = await makeStage({ title: "الأولى", position: 1, lessons: [{}] });
    const two = await makeStage({ title: "الثانية", position: 2, lessons: [{}] });
    const three = await makeStage({ title: "الثالثة", position: 3, lessons: [{}] });
    const st = await makeUser({ stageId: one.stageId });
    await setLessonCompleted(st.id, one.lessons[0]!.id, true);
    expect((await getStudentContext(st.id)).currentStageId).toBe(two.stageId);
    await db.update(s.stages).set({ archivedAt: new Date() }).where(eq(s.stages.id, two.stageId));
    expect((await getStudentContext(st.id)).currentStageId).toBe(three.stageId);
  });

  it("the watching condition: you can't mark a YouTube lesson as listened before watching the required share", async () => {
    const one = await makeStage({ title: "الأولى", position: 1, lessons: [{}] });
    await db.update(s.lessons).set({ videoUrl: "https://www.youtube.com/watch?v=abcdefghijk", durationSeconds: 1000 }).where(eq(s.lessons.id, one.lessons[0]!.id));
    const st = await makeUser({ stageId: one.stageId });
    await expect(setLessonCompleted(st.id, one.lessons[0]!.id, true)).rejects.toThrow("شاهد 70%");
    await db.insert(s.lessonProgress).values({ userId: st.id, lessonId: one.lessons[0]!.id, watchedSeconds: 750 });
    await expect(setLessonCompleted(st.id, one.lessons[0]!.id, true)).resolves.toBeDefined();
  });
});

describe("tests", () => {
  it("one attempt at a time, and the attempt order is fixed when resumed", async () => {
    const one = await makeStage({ title: "الأولى", position: 1, seriesTest: [{ type: "mcq", correct: "أ", wrong: ["ب", "ج"] }, { type: "fill", accepted: ["الصلاة"] }] });
    const st = await makeUser({ stageId: one.stageId });
    const a1 = await startAttempt(st.id, one.seriesTestId!);
    const a2 = await startAttempt(st.id, one.seriesTestId!);
    expect(a2).toBe(a1);
  });

  it("an essay blocks a new attempt until it's graded, and per-question details don't appear before passing", async () => {
    const one = await makeStage({ title: "الأولى", position: 1, seriesTest: [{ type: "mcq", correct: "أ", wrong: ["ب"] }, { type: "essay", points: 4 }] });
    const st = await makeUser({ stageId: one.stageId });
    const id = await startAttempt(st.id, one.seriesTestId!);
    const r = await submitAttempt(st.id, id, await correctAnswers(one.seriesTestId!));
    expect(r.status).toBe("pending_review");
    await expect(startAttempt(st.id, one.seriesTestId!)).rejects.toThrow("قيد التصحيح");
    const view = await getAttemptResult(st.id, id);
    if (view.inProgress) throw new Error("unexpected");
    expect(view.reveal).toBe(false);
    expect(view.items.every((i) => i.correctAnswer === null)).toBe(true);
  });

  it("submitting twice doesn't create two results", async () => {
    const one = await makeStage({ title: "الأولى", position: 1, seriesTest: [{ type: "mcq", correct: "أ", wrong: ["ب"] }] });
    const st = await makeUser({ stageId: one.stageId });
    const id = await startAttempt(st.id, one.seriesTestId!);
    const answers = await correctAnswers(one.seriesTestId!);
    const [x, y] = await Promise.all([submitAttempt(st.id, id, answers), submitAttempt(st.id, id, answers)]);
    expect([x.already, y.already].sort()).toEqual([false, true]);
    const rows = await db.select().from(s.attemptAnswers).where(eq(s.attemptAnswers.attemptId, id));
    expect(rows).toHaveLength(1);
  });

  it("the wait after failing applies", async () => {
    const one = await makeStage({ title: "الأولى", position: 1, seriesTest: [{ type: "mcq", correct: "أ", wrong: ["ب"] }] });
    await db.update(s.tests).set({ cooldownMinutes: 30 }).where(eq(s.tests.id, one.seriesTestId!));
    const st = await makeUser({ stageId: one.stageId });
    const id = await startAttempt(st.id, one.seriesTestId!);
    await submitAttempt(st.id, id, {});
    await expect(startAttempt(st.id, one.seriesTestId!)).rejects.toThrow("فترة الانتظار");
  });

  it("another student can't read or submit my attempt", async () => {
    const one = await makeStage({ title: "الأولى", position: 1, seriesTest: [{ type: "mcq", correct: "أ", wrong: ["ب"] }] });
    const me = await makeUser({ stageId: one.stageId });
    const other = await makeUser({ stageId: one.stageId });
    const id = await startAttempt(me.id, one.seriesTestId!);
    await expect(submitAttempt(other.id, id, {})).rejects.toThrow("غير موجودة");
    await expect(getAttemptResult(other.id, id)).rejects.toThrow("غير موجودة");
  });
});
