import { and, eq, isNull } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import { hideComment, discussionsInbox, lessonComments, postComment } from "@/server/services/comments";
import { archive, setStatus } from "@/server/services/content-admin";
import { gradeAttempt, reviewQueue } from "@/server/services/grading";
import { getStudentContext, setLessonCompleted } from "@/server/services/learning";
import { acceptInvite, changeStaffRole, inviteStaff, resetStaffTwoFactor } from "@/server/services/staff";
import { moveStudentToStage, suspendStudent } from "@/server/services/students-admin";
import { startAttempt, submitAttempt } from "@/server/services/tests";
import { addQuestion, updateQuestion, validateQuestion } from "@/server/services/tests-admin";
import { correctAnswers, makeStage, makeTest, makeUser, resetDb } from "../helpers/factory";

beforeEach(resetDb);

describe("essay grading", () => {
  it("the grader's grade finalizes the result, notifies the student, and moves them if the stage is complete", async () => {
    const one = await makeStage({ title: "الأولى", position: 1, seriesTest: [{ type: "mcq", correct: "أ", wrong: ["ب"] }, { type: "essay", points: 4 }] });
    const two = await makeStage({ title: "الثانية", position: 2, lessons: [{}] });
    const st = await makeUser({ stageId: one.stageId });
    const grader = await makeUser({ role: "grader", twoFactor: true });
    const id = await startAttempt(st.id, one.seriesTestId!);
    await submitAttempt(st.id, id, await correctAnswers(one.seriesTestId!));

    const [item] = await reviewQueue();
    expect(item!.essays).toHaveLength(1);
    await expect(gradeAttempt(grader.id, id, [{ answerId: item!.essays[0]!.answerId, points: 9 }])).rejects.toThrow("بين 0 و4");
    const out = await gradeAttempt(grader.id, id, [{ answerId: item!.essays[0]!.answerId, points: 3, feedback: "جيد" }]);
    expect(out).toMatchObject({ score: 80, passed: true });
    expect(await reviewQueue()).toHaveLength(0);
    expect((await getStudentContext(st.id)).currentStageId).toBe(two.stageId);
    const n = await db.select().from(s.notifications).where(eq(s.notifications.userId, st.id));
    expect(n.map((x) => x.type)).toEqual(expect.arrayContaining(["essay_graded", "stage_completed"]));
    await expect(gradeAttempt(grader.id, id, [{ answerId: item!.essays[0]!.answerId, points: 4 }])).rejects.toThrow("بالفعل");
  });
});

describe("student management", () => {
  it("returning to a completed stage requires confirmation, then wipes its progress and revokes its certificate", async () => {
    const one = await makeStage({ title: "الأولى", position: 1, lessons: [{}] });
    const two = await makeStage({ title: "الثانية", position: 2, lessons: [{}] });
    const st = await makeUser({ stageId: one.stageId });
    const admin = await makeUser({ role: "admin", twoFactor: true });
    await setLessonCompleted(st.id, one.lessons[0]!.id, true);
    expect((await getStudentContext(st.id)).currentStageId).toBe(two.stageId);

    await expect(moveStudentToStage(admin, st.id, one.stageId, { reset: false })).rejects.toThrow("مسح تقدمه");
    await moveStudentToStage(admin, st.id, one.stageId, { reset: true });
    const ctx = await getStudentContext(st.id);
    expect(ctx.currentStageId).toBe(one.stageId);
    expect(ctx.certificates).toHaveLength(0);
    const log = await db.select().from(s.auditLogs).where(eq(s.auditLogs.action, "student.stage_change"));
    expect(log).toHaveLength(1);
  });

  it("suspension ends all sessions immediately", async () => {
    const st = await makeUser();
    const admin = await makeUser({ role: "admin", twoFactor: true });
    await db.insert(s.sessions).values({ id: "sess1", token: "tok1", userId: st.id, expiresAt: new Date(Date.now() + 86400_000) });
    await suspendStudent(admin, st.id, "مخالفة");
    expect(await db.select().from(s.sessions).where(eq(s.sessions.userId, st.id))).toHaveLength(0);
    const [u] = await db.select().from(s.users).where(eq(s.users.id, st.id));
    expect(u).toMatchObject({ status: "suspended", suspendedReason: "مخالفة" });
  });
});

describe("the team", () => {
  it("an invitation creates a staff member with their own password, and an administrator can't grant the administrator role", async () => {
    const admin = await makeUser({ role: "admin", twoFactor: true });
    await expect(inviteStaff(admin, "new@staff.test", "admin")).rejects.toThrow("لا يمكنك منح");
    await inviteStaff(admin, "New@Staff.test", "grader");
    const [mail] = await db.select().from(s.emailLog).where(eq(s.emailLog.template, "staffInvite"));
    const token = mail!.devBody!.match(/\/invite\/([A-Za-z0-9_-]+)/)![1]!;
    await acceptInvite(token, { name: "مصحح جديد", password: "a-strong-password" });
    const [u] = await db.select().from(s.users).where(eq(s.users.email, "new@staff.test"));
    expect(u).toMatchObject({ role: "grader", emailVerified: true, twoFactorEnabled: false });
    await expect(acceptInvite(token, { name: "x", password: "a-strong-password" })).rejects.toThrow("غير صالحة");
  });

  it("the last owner can't be demoted", async () => {
    const owner = await makeUser({ role: "owner", twoFactor: true });
    const other = await makeUser({ role: "owner", twoFactor: true });
    await changeStaffRole(owner, other.id, "admin");
    await expect(changeStaffRole(other, owner.id, "admin")).rejects.toThrow();
    await expect(changeStaffRole(owner, owner.id, "admin")).rejects.toThrow("بنفسك");
  });
});

describe("staff two-factor reset", () => {
  it("disables 2FA and ends sessions for a lower role only, never for oneself", async () => {
    const owner = await makeUser({ role: "owner", twoFactor: true });
    const admin = await makeUser({ role: "admin", twoFactor: true });
    const grader = await makeUser({ role: "grader", twoFactor: true });
    await db.insert(s.sessions).values({ id: "sess-g", token: "tok-g", userId: grader.id, expiresAt: new Date(Date.now() + 1e9), createdAt: new Date(), updatedAt: new Date() });

    await expect(resetStaffTwoFactor(admin, owner.id)).rejects.toThrow("لا تملك صلاحية");
    await expect(resetStaffTwoFactor(owner, owner.id)).rejects.toThrow("لحسابك");
    await resetStaffTwoFactor(admin, grader.id);

    const [g] = await db.select().from(s.users).where(eq(s.users.id, grader.id));
    expect(g!.twoFactorEnabled).toBe(false);
    expect(await db.select().from(s.sessions).where(eq(s.sessions.userId, grader.id))).toHaveLength(0);
  });
});

describe("content and test editing", () => {
  it("a test with no questions isn't published, and question validation is by type", async () => {
    const one = await makeStage({ title: "الأولى", position: 1, lessons: [{}] });
    const editor = await makeUser({ role: "editor", twoFactor: true });
    const testId = await makeTest(one.seriesId, null, [], { status: "draft" });
    await expect(setStatus(editor, "test", testId, "published")).rejects.toThrow("سؤالًا واحدًا");
    expect(() => validateQuestion({ type: "mcq", prompt: "س", points: 1, explanation: null, acceptedAnswers: null, modelAnswer: null, options: [{ text: "أ", isCorrect: false }, { text: "ب", isCorrect: false }] })).toThrow(
      "إجابة صحيحة",
    );
    expect(() => validateQuestion({ type: "fill", prompt: "س", points: 1, explanation: null, acceptedAnswers: [" "], modelAnswer: null, options: [] })).toThrow("إجابة مقبولة");
    const qid = await addQuestion(editor, testId, { type: "true_false", prompt: "س", points: 1, explanation: null, acceptedAnswers: null, modelAnswer: null, options: [{ text: "خطأ", isCorrect: true }] });
    const opts = await db.select().from(s.questionOptions).where(eq(s.questionOptions.questionId, qid));
    expect(opts.map((o) => [o.text, o.isCorrect])).toEqual([
      ["صح", false],
      ["خطأ", true],
    ]);
    await setStatus(editor, "test", testId, "published");
  });

  it("editing a question after the attempt keeps the old answer as it was", async () => {
    const one = await makeStage({ title: "الأولى", position: 1, seriesTest: [{ type: "mcq", correct: "أ", wrong: ["ب"] }] });
    const st = await makeUser({ stageId: one.stageId });
    const editor = await makeUser({ role: "editor", twoFactor: true });
    const id = await startAttempt(st.id, one.seriesTestId!);
    await submitAttempt(st.id, id, await correctAnswers(one.seriesTestId!));
    const [q] = await db.select().from(s.questions).where(eq(s.questions.testId, one.seriesTestId!));
    await updateQuestion(editor, q!.id, { type: "mcq", prompt: "نص جديد", points: 1, explanation: null, acceptedAnswers: null, modelAnswer: null, options: [{ text: "ج", isCorrect: true }, { text: "د", isCorrect: false }] });
    const [ans] = await db.select().from(s.attemptAnswers).where(eq(s.attemptAnswers.attemptId, id));
    expect(ans).toMatchObject({ questionSnapshot: "سؤال 1", answerSnapshot: "أ", isCorrect: true });
  });

  it("archiving a lesson keeps the progress and a student who finished the rest moves on", async () => {
    const one = await makeStage({ title: "الأولى", position: 1, lessons: [{}, {}] });
    const two = await makeStage({ title: "الثانية", position: 2, lessons: [{}] });
    const st = await makeUser({ stageId: one.stageId });
    const editor = await makeUser({ role: "editor", twoFactor: true });
    await setLessonCompleted(st.id, one.lessons[0]!.id, true);
    await archive(editor, "lesson", one.lessons[1]!.id);
    expect((await getStudentContext(st.id)).currentStageId).toBe(two.stageId);
    expect(await db.select().from(s.lessonProgress).where(eq(s.lessonProgress.userId, st.id))).toHaveLength(1);
  });
});

describe("discussions", () => {
  it("a student replying to a reply goes under the main comment, the author is notified, and hiding the comment hides its replies", async () => {
    const one = await makeStage({ title: "الأولى", position: 1, lessons: [{}] });
    const two = await makeStage({ title: "الثانية", position: 2, lessons: [{}] });
    const a = await makeUser({ stageId: one.stageId, name: "عبد الله محمد" });
    const b = await makeUser({ stageId: one.stageId });
    const grader = await makeUser({ role: "grader", twoFactor: true, name: "الشيخ" });
    const lesson = one.lessons[0]!.id;
    const root = await postComment(a, lesson, "سؤال", null);
    const reply = await postComment(grader, lesson, "جواب", root);
    await postComment(b, lesson, "رد على الرد", reply);
    const thread = await lessonComments(lesson, b.id);
    expect(thread).toHaveLength(1);
    expect(thread[0]!.authorName).toBe("عبد الله");
    expect(thread[0]!.replies.map((r) => r.body)).toEqual(["جواب", "رد على الرد"]);
    expect((await discussionsInbox({ onlyUnanswered: true })).items).toHaveLength(0);
    const n = await db.select().from(s.notifications).where(eq(s.notifications.userId, a.id));
    expect(n).toHaveLength(2);
    // A student in a locked stage can't post a comment
    await expect(postComment(a, two.lessons[0]!.id, "x", null)).rejects.toThrow("لم تُفتح");
    await expect(hideComment({ id: b.id, canModerate: false }, root)).rejects.toThrow("غيرك");
    await hideComment({ id: grader.id, canModerate: true }, root);
    expect(await lessonComments(lesson, b.id)).toHaveLength(0);
    expect(await db.select().from(s.comments).where(and(eq(s.comments.lessonId, lesson), isNull(s.comments.hiddenAt)))).toHaveLength(0);
  });
});
