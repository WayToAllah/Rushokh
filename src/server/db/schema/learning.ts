import { boolean, index, integer, jsonb, numeric, pgTable, primaryKey, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./auth";
import { books, lessons, questionOptions, questions, stages, tests } from "./content";

export const GENDERS = ["male", "female"] as const;
export type Gender = (typeof GENDERS)[number];

/** The student's study data, separate from the account itself */
export const studentProfiles = pgTable("student_profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  gender: text("gender", { enum: GENDERS }),
  phone: text("phone"),
  birthYear: integer("birth_year"),
  city: text("city"),
  currentStageId: integer("current_stage_id").references(() => stages.id, { onDelete: "set null" }),
  // Last lesson opened (for the "continue where you left off" button)
  lastLessonId: integer("last_lesson_id").references(() => lessons.id, { onDelete: "set null" }),
  emailNotifications: boolean("email_notifications").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const lessonProgress = pgTable(
  "lesson_progress",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lessonId: integer("lesson_id")
      .notNull()
      .references(() => lessons.id, { onDelete: "cascade" }),
    // The lesson counts as "listened" once this is set
    completedAt: timestamp("completed_at", { withTimezone: true }),
    // Actual watch time (from the YouTube player), and where they stopped to resume from the same spot
    watchedSeconds: integer("watched_seconds").notNull().default(0),
    lastPositionSeconds: integer("last_position_seconds").notNull().default(0),
    firstOpenedAt: timestamp("first_opened_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.lessonId] }), index("lesson_progress_lesson_idx").on(t.lessonId)],
);

export const bookProgress = pgTable(
  "book_progress",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    bookId: integer("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    currentPage: integer("current_page").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.bookId] })],
);

/**
 * Attempt states:
 *   in_progress     the student opened the test and hasn't submitted (the question order is fixed in question_order)
 *   pending_review  submitted and contains essay questions awaiting grading
 *   graded          final result
 */
export const ATTEMPT_STATUSES = ["in_progress", "pending_review", "graded"] as const;
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number];

export const testAttempts = pgTable(
  "test_attempts",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    testId: integer("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    status: text("status", { enum: ATTEMPT_STATUSES }).notNull().default("in_progress"),
    // The order of questions and options shown to the student, and only these are accepted on submission
    questionOrder: jsonb("question_order").$type<{ questionId: number; optionIds: number[] }[]>().notNull(),
    // Draft answers saved while the student is solving (so nothing is lost if the page closes)
    draft: jsonb("draft").$type<Record<string, { optionId?: number | null; text?: string | null }>>(),
    earnedPoints: numeric("earned_points", { precision: 8, scale: 2, mode: "number" }),
    totalPoints: integer("total_points"),
    score: integer("score"),
    passed: boolean("passed").notNull().default(false),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    gradedAt: timestamp("graded_at", { withTimezone: true }),
    gradedById: text("graded_by_id").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [
    index("test_attempts_user_test_idx").on(t.userId, t.testId),
    index("test_attempts_status_idx").on(t.status),
    // Only one open attempt (in progress or awaiting grading) per student per test
    uniqueIndex("test_attempts_one_open_uq")
      .on(t.userId, t.testId)
      .where(sql`${t.status} in ('in_progress', 'pending_review')`),
  ],
);

export const attemptAnswers = pgTable(
  "attempt_answers",
  {
    id: serial("id").primaryKey(),
    attemptId: integer("attempt_id")
      .notNull()
      .references(() => testAttempts.id, { onDelete: "cascade" }),
    questionId: integer("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    optionId: integer("option_id").references(() => questionOptions.id, { onDelete: "set null" }),
    // A snapshot of the question and answer at submission, so editing the question later doesn't change the old record
    questionSnapshot: text("question_snapshot").notNull(),
    answerSnapshot: text("answer_snapshot"),
    textAnswer: text("text_answer"),
    // true / false / null = awaiting grading
    isCorrect: boolean("is_correct"),
    pointsAwarded: numeric("points_awarded", { precision: 8, scale: 2, mode: "number" }),
    maxPoints: integer("max_points").notNull(),
    feedback: text("feedback"),
    gradedAt: timestamp("graded_at", { withTimezone: true }),
  },
  (t) => [index("attempt_answers_attempt_idx").on(t.attemptId), uniqueIndex("attempt_answers_uq").on(t.attemptId, t.questionId)],
);

/** Stage completion = certificate. A snapshot of the data at issuance, and a public verification code anyone can check */
export const stageCompletions = pgTable(
  "stage_completions",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    stageId: integer("stage_id")
      .notNull()
      .references(() => stages.id, { onDelete: "restrict" }),
    certificateCode: text("certificate_code").notNull().unique(),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
    snapshot: jsonb("snapshot")
      .$type<{ studentName: string; stageTitle: string; lessons: number; books: number; tests: number; gender: string | null }>()
      .notNull(),
    // An old certificate number from the previous system (RSK-000123) so old printed certificates stay verifiable
    legacyNumber: text("legacy_number"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedReason: text("revoked_reason"),
  },
  (t) => [
    uniqueIndex("stage_completions_active_uq")
      .on(t.userId, t.stageId)
      .where(sql`${t.revokedAt} is null`),
    uniqueIndex("stage_completions_legacy_uq").on(t.legacyNumber),
  ],
);
