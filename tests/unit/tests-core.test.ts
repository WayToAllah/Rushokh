import { describe, expect, it } from "vitest";
import {
  buildQuestionOrder,
  checkEligibility,
  finalizeAfterReview,
  gradeSubmission,
  isPastDeadline,
  revealDetails,
  type QItem,
} from "@/server/services/tests-core";
import { normalizeArabic } from "@/lib/arabic";

const q = (id: number, type: QItem["type"], extra: Partial<QItem> = {}): QItem => ({
  id,
  type,
  prompt: `س${id}`,
  points: 1,
  position: id,
  acceptedAnswers: null,
  modelAnswer: null,
  explanation: null,
  options: [],
  ...extra,
});
const opts = (base: number, correctIdx: number, n = 4) =>
  Array.from({ length: n }, (_, i) => ({ id: base + i, text: `خيار ${i}`, isCorrect: i === correctIdx, position: i }));

const mcq = q(1, "mcq", { options: opts(10, 2) });
const tf = q(2, "true_false", { options: [{ id: 20, text: "صح", isCorrect: false, position: 0 }, { id: 21, text: "خطأ", isCorrect: true, position: 1 }] });
const fill = q(3, "fill", { acceptedAnswers: ["الصلاة"], points: 2 });
const essay = q(4, "essay", { points: 5 });

describe("question order", () => {
  it("without shuffling: in the admin's order", () => {
    const order = buildQuestionOrder([essay, mcq, tf], { shuffleQuestions: false, shuffleOptions: false });
    expect(order.map((o) => o.questionId)).toEqual([1, 2, 4]);
  });

  it("shuffling covers multiple-choice options only, not true/false", () => {
    let i = 0;
    const rand = () => [0.1, 0.9, 0.5, 0.2, 0.7][i++ % 5]!;
    const order = buildQuestionOrder([mcq, tf], { shuffleQuestions: true, shuffleOptions: true }, rand);
    expect(order.find((o) => o.questionId === 2)!.optionIds).toEqual([20, 21]);
    expect([...order.find((o) => o.questionId === 1)!.optionIds].sort()).toEqual([10, 11, 12, 13]);
  });
});

describe("grading", () => {
  const order = buildQuestionOrder([mcq, tf, fill], { shuffleQuestions: false, shuffleOptions: false });

  it("auto-grading with points per question", () => {
    const r = gradeSubmission([mcq, tf, fill], order, { "1": { optionId: 12 }, "2": { optionId: 20 }, "3": { text: "الصّلاةُ" } }, 60);
    expect(r.earned).toBe(3);
    expect(r.total).toBe(4);
    expect(r.score).toBe(75);
    expect(r.passed).toBe(true);
    expect(r.rows.map((x) => x.isCorrect)).toEqual([true, false, true]);
  });

  it("an option that wasn't shown to the student, or one from another question, isn't accepted", () => {
    const r = gradeSubmission([mcq, tf], order, { "1": { optionId: 21 }, "2": { optionId: 12 } }, 60);
    expect(r.rows.map((x) => x.optionId)).toEqual([null, null]);
    expect(r.earned).toBe(0);
  });

  it("a question not in the attempt order isn't graded or counted", () => {
    const r = gradeSubmission([mcq, tf, fill, essay], order, { "4": { text: "إجابة" } }, 60);
    expect(r.rows.length).toBe(3);
    expect(r.pendingCount).toBe(0);
  });

  it("a written essay awaits the grader, and an empty essay is zero immediately", () => {
    const o = buildQuestionOrder([mcq, essay], { shuffleQuestions: false, shuffleOptions: false });
    const written = gradeSubmission([mcq, essay], o, { "1": { optionId: 12 }, "4": { text: "شرح" } }, 60);
    expect(written).toMatchObject({ status: "pending_review", pendingCount: 1, passed: false });
    const empty = gradeSubmission([mcq, essay], o, { "1": { optionId: 12 }, "4": { text: "   " } }, 60);
    expect(empty).toMatchObject({ status: "graded", pendingCount: 0, score: 17 });
  });

  it("recomputing after grading", () => {
    expect(finalizeAfterReview([{ pointsAwarded: 1, maxPoints: 1 }, { pointsAwarded: 3.5, maxPoints: 5 }], 60)).toEqual({ earned: 4.5, total: 6, score: 75, passed: true });
  });
});

describe("attempt eligibility", () => {
  const now = new Date("2026-10-25T12:00:00Z");
  const at = (min: number) => new Date(now.getTime() - min * 60_000);

  it("an in-progress attempt is always resumed", () => {
    expect(checkEligibility({ maxAttempts: 1, cooldownMinutes: 60 }, [{ status: "in_progress", passed: false, submittedAt: null }], 3, now)).toMatchObject({ ok: true, resumeAttempt: true });
  });

  it("an attempt awaiting grading blocks a new one", () => {
    expect(checkEligibility({ maxAttempts: null, cooldownMinutes: 0 }, [{ status: "pending_review", passed: false, submittedAt: at(5) }], 3, now)).toMatchObject({ ok: false, reason: "pending_review" });
  });

  it("the wait between attempts after failing", () => {
    const r = checkEligibility({ maxAttempts: null, cooldownMinutes: 30 }, [{ status: "graded", passed: false, submittedAt: at(10) }], 3, now);
    expect(r).toMatchObject({ ok: false, reason: "cooldown" });
    if (!r.ok) expect(r.retryAt?.toISOString()).toBe(new Date(now.getTime() + 20 * 60_000).toISOString());
    expect(checkEligibility({ maxAttempts: null, cooldownMinutes: 30 }, [{ status: "graded", passed: false, submittedAt: at(31) }], 3, now).ok).toBe(true);
  });

  it("maximum attempts", () => {
    const tried = [{ status: "graded" as const, passed: false, submittedAt: at(100) }, { status: "graded" as const, passed: false, submittedAt: at(90) }];
    expect(checkEligibility({ maxAttempts: 2, cooldownMinutes: 0 }, tried, 3, now)).toMatchObject({ ok: false, reason: "max_attempts" });
    expect(checkEligibility({ maxAttempts: 3, cooldownMinutes: 0 }, tried, 3, now)).toMatchObject({ ok: true, attemptsLeft: 1 });
  });

  it("a test with no questions can't be started", () => {
    expect(checkEligibility({ maxAttempts: null, cooldownMinutes: 0 }, [], 0, now)).toMatchObject({ ok: false, reason: "no_questions" });
  });

  it("time limit with a grace period", () => {
    const started = new Date(now.getTime() - 31 * 60_000);
    expect(isPastDeadline(started, 30, now)).toBe(false);
    expect(isPastDeadline(new Date(now.getTime() - 33 * 60_000), 30, now)).toBe(true);
    expect(isPastDeadline(started, null, now)).toBe(false);
  });

  it("revealing details: never before passing in after_pass mode", () => {
    expect(revealDetails("after_pass", false)).toBe(false);
    expect(revealDetails("after_pass", true)).toBe(true);
    expect(revealDetails("score_only", true)).toBe(false);
    expect(revealDetails("full", false)).toBe(true);
  });
});

describe("Arabic text normalization", () => {
  it("ignores diacritics, hamza and ta marbuta", () => {
    expect(normalizeArabic("  الصَّلاةُ.  ")).toBe(normalizeArabic("الصلاه"));
    expect(normalizeArabic("إسلام")).toBe(normalizeArabic("اسلام"));
    expect(normalizeArabic("مُصطفى")).toBe("مصطفي");
  });
});
