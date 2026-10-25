/**
 * Test logic: attempt question order, grading, eligibility to start an attempt, and what the student sees after submitting.
 * Pure functions with no database, tested in tests/unit/tests-core.test.ts.
 */
import { matchesAccepted } from "@/lib/arabic";
import type { FeedbackMode, QuestionType } from "@/server/db/schema/content";

export type QOption = { id: number; text: string; isCorrect: boolean; position: number };
export type QItem = {
  id: number;
  type: QuestionType;
  prompt: string;
  points: number;
  position: number;
  acceptedAnswers: string[] | null;
  modelAnswer: string | null;
  explanation: string | null;
  options: QOption[];
};
export type TestSettings = {
  passPercent: number;
  maxAttempts: number | null;
  cooldownMinutes: number;
  timeLimitMinutes: number | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  feedbackMode: FeedbackMode;
};
export type QuestionOrder = { questionId: number; optionIds: number[] }[];
export type SubmittedAnswer = { optionId?: number | null; text?: string | null };
export type SubmittedAnswers = Record<string, SubmittedAnswer>;

export const MAX_FILL_LENGTH = 500;
export const MAX_ESSAY_LENGTH = 5000;
/** Grace after the time limit ends (network latency, slow submission) */
export const TIME_LIMIT_GRACE_MS = 90_000;

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** The attempt order is fixed when it starts and stored with it. True/false isn't shuffled (true always comes first). */
export function buildQuestionOrder(questions: QItem[], s: Pick<TestSettings, "shuffleQuestions" | "shuffleOptions">, rand = Math.random): QuestionOrder {
  const base = [...questions].sort((a, b) => a.position - b.position || a.id - b.id);
  const ordered = s.shuffleQuestions ? shuffle(base, rand) : base;
  return ordered.map((q) => {
    const opts = [...q.options].sort((a, b) => a.position - b.position || a.id - b.id).map((o) => o.id);
    return { questionId: q.id, optionIds: s.shuffleOptions && q.type === "mcq" ? shuffle(opts, rand) : opts };
  });
}

export type GradedRow = {
  questionId: number;
  optionId: number | null;
  textAnswer: string | null;
  questionSnapshot: string;
  answerSnapshot: string | null;
  isCorrect: boolean | null;
  pointsAwarded: number | null;
  maxPoints: number;
};

export type GradeResult = {
  rows: GradedRow[];
  earned: number;
  total: number;
  pendingCount: number;
  status: "graded" | "pending_review";
  score: number;
  passed: boolean;
};

export function scoreOf(earned: number, total: number): number {
  return total > 0 ? Math.round((earned / total) * 100) : 0;
}

/**
 * Grades an attempt. Only questions in the attempt order are graded, and only an option that was shown to the student is accepted.
 * Essay: if the student wrote something it awaits the grader, if it's empty it scores zero immediately.
 */
export function gradeSubmission(questions: QItem[], order: QuestionOrder, answers: SubmittedAnswers, passPercent: number): GradeResult {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const rows: GradedRow[] = [];
  let earned = 0;
  let total = 0;
  let pendingCount = 0;

  for (const entry of order) {
    const q = byId.get(entry.questionId);
    if (!q) continue; // A question deleted after the attempt started doesn't count
    const max = Math.max(1, q.points);
    total += max;
    const a = answers[String(q.id)] ?? {};
    const row: GradedRow = {
      questionId: q.id,
      optionId: null,
      textAnswer: null,
      questionSnapshot: q.prompt,
      answerSnapshot: null,
      isCorrect: false,
      pointsAwarded: 0,
      maxPoints: max,
    };

    if (q.type === "mcq" || q.type === "true_false") {
      const chosen = typeof a.optionId === "number" && entry.optionIds.includes(a.optionId) ? q.options.find((o) => o.id === a.optionId) : undefined;
      row.optionId = chosen?.id ?? null;
      row.answerSnapshot = chosen?.text ?? null;
      row.isCorrect = !!chosen?.isCorrect;
    } else if (q.type === "fill") {
      const text = typeof a.text === "string" ? a.text.trim().slice(0, MAX_FILL_LENGTH) : "";
      row.textAnswer = text || null;
      row.answerSnapshot = text || null;
      row.isCorrect = !!text && matchesAccepted(text, q.acceptedAnswers ?? []);
    } else {
      const text = typeof a.text === "string" ? a.text.trim().slice(0, MAX_ESSAY_LENGTH) : "";
      row.textAnswer = text || null;
      row.answerSnapshot = text || null;
      if (text) {
        row.isCorrect = null;
        row.pointsAwarded = null;
        pendingCount++;
      }
    }

    if (row.isCorrect === true) {
      row.pointsAwarded = max;
      earned += max;
    }
    rows.push(row);
  }

  const status = pendingCount > 0 ? "pending_review" : "graded";
  const score = scoreOf(earned, total);
  return { rows, earned, total, pendingCount, status, score, passed: status === "graded" && score >= passPercent };
}

/** Recomputes the result after essay grading */
export function finalizeAfterReview(rows: { pointsAwarded: number | null; maxPoints: number }[], passPercent: number) {
  const earned = rows.reduce((s, r) => s + (r.pointsAwarded ?? 0), 0);
  const total = rows.reduce((s, r) => s + r.maxPoints, 0);
  const score = scoreOf(earned, total);
  return { earned, total, score, passed: score >= passPercent };
}

export type AttemptSummary = { status: "in_progress" | "pending_review" | "graded"; passed: boolean; submittedAt: Date | null };

export type Eligibility =
  | { ok: true; resumeAttempt: boolean; attemptsLeft: number | null }
  | { ok: false; reason: "pending_review" | "max_attempts" | "cooldown" | "no_questions"; retryAt?: Date };

/** Can the student start an attempt now? (an in-progress attempt is always resumed) */
export function checkEligibility(
  settings: Pick<TestSettings, "maxAttempts" | "cooldownMinutes">,
  attempts: AttemptSummary[],
  questionCount: number,
  now = new Date(),
): Eligibility {
  if (questionCount === 0) return { ok: false, reason: "no_questions" };
  if (attempts.some((a) => a.status === "in_progress")) return { ok: true, resumeAttempt: true, attemptsLeft: null };
  if (attempts.some((a) => a.status === "pending_review")) return { ok: false, reason: "pending_review" };
  const submitted = attempts.filter((a) => a.submittedAt);
  if (settings.maxAttempts != null && submitted.length >= settings.maxAttempts) return { ok: false, reason: "max_attempts" };
  const last = submitted.map((a) => a.submittedAt!).sort((x, y) => y.getTime() - x.getTime())[0];
  const lastAttempt = submitted.find((a) => a.submittedAt === last);
  if (last && settings.cooldownMinutes > 0 && lastAttempt && !lastAttempt.passed) {
    const retryAt = new Date(last.getTime() + settings.cooldownMinutes * 60_000);
    if (retryAt > now) return { ok: false, reason: "cooldown", retryAt };
  }
  return {
    ok: true,
    resumeAttempt: false,
    attemptsLeft: settings.maxAttempts == null ? null : settings.maxAttempts - submitted.length,
  };
}

export function deadlineOf(startedAt: Date, timeLimitMinutes: number | null): Date | null {
  return timeLimitMinutes ? new Date(startedAt.getTime() + timeLimitMinutes * 60_000) : null;
}

export function isPastDeadline(startedAt: Date, timeLimitMinutes: number | null, now = new Date()): boolean {
  const d = deadlineOf(startedAt, timeLimitMinutes);
  return !!d && now.getTime() > d.getTime() + TIME_LIMIT_GRACE_MS;
}

/** Is the student allowed to see each question's details (correct/wrong, the correct answer, the explanation)? */
export function revealDetails(mode: FeedbackMode, everPassed: boolean): boolean {
  if (mode === "full") return true;
  if (mode === "after_pass") return everPassed;
  return false;
}
