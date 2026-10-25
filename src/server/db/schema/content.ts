import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

/**
 * Curriculum content: stage ← subject (via stage_subjects) ← series ← lessons / books / tests ← questions ← options.
 *
 * Two rules apply to every table here:
 * 1) `status`: anything new starts as a draft (draft) and students don't see it until published (published).
 * 2) Nothing is deleted outright: archiving (archived_at) hides it from students and admins, and student
 *    progress and certificates in it are preserved. Real deletion happens only on drafts that never had any activity.
 */

export const CONTENT_STATUSES = ["draft", "published"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};
const lifecycle = {
  status: text("status", { enum: CONTENT_STATUSES }).notNull().default("draft"),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
};

export const stages = pgTable(
  "stages",
  {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    description: text("description"),
    position: integer("position").notNull().default(0),
    ...lifecycle,
    ...timestamps,
  },
  (t) => [index("stages_position_idx").on(t.position)],
);

export const subjects = pgTable("subjects", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  icon: text("icon"),
  description: text("description"),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  ...timestamps,
});

export const stageSubjects = pgTable(
  "stage_subjects",
  {
    id: serial("id").primaryKey(),
    stageId: integer("stage_id")
      .notNull()
      .references(() => stages.id, { onDelete: "restrict" }),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "restrict" }),
    position: integer("position").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("stage_subjects_active_uq")
      .on(t.stageId, t.subjectId)
      .where(sql`${t.archivedAt} is null`),
    index("stage_subjects_stage_idx").on(t.stageId),
  ],
);

export const series = pgTable(
  "series",
  {
    id: serial("id").primaryKey(),
    stageSubjectId: integer("stage_subject_id")
      .notNull()
      .references(() => stageSubjects.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    description: text("description"),
    // A link to the whole series (YouTube playlist, for example)
    playlistUrl: text("playlist_url"),
    position: integer("position").notNull().default(0),
    ...lifecycle,
    ...timestamps,
  },
  (t) => [index("series_stage_subject_idx").on(t.stageSubjectId)],
);

export const lessons = pgTable(
  "lessons",
  {
    id: serial("id").primaryKey(),
    seriesId: integer("series_id")
      .notNull()
      .references(() => series.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    videoUrl: text("video_url"),
    durationSeconds: integer("duration_seconds"),
    summary: text("summary"),
    summaryFileUrl: text("summary_file_url"),
    position: integer("position").notNull().default(0),
    ...lifecycle,
    ...timestamps,
  },
  (t) => [index("lessons_series_idx").on(t.seriesId, t.position)],
);

export const books = pgTable(
  "books",
  {
    id: serial("id").primaryKey(),
    seriesId: integer("series_id")
      .notNull()
      .references(() => series.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    author: text("author"),
    fileUrl: text("file_url"),
    totalPages: integer("total_pages").notNull().default(0),
    position: integer("position").notNull().default(0),
    ...lifecycle,
    ...timestamps,
  },
  (t) => [index("books_series_idx").on(t.seriesId)],
);

/** How much the student sees after an attempt:
 *  score_only: the percentage only
 *  after_pass: the percentage, and the per-question breakdown only after passing (prevents guessing answers by repeated attempts)
 *  full:       the per-question breakdown with the correct answer and its explanation right away (practice tests) */
export const FEEDBACK_MODES = ["score_only", "after_pass", "full"] as const;
export type FeedbackMode = (typeof FEEDBACK_MODES)[number];

export const tests = pgTable(
  "tests",
  {
    id: serial("id").primaryKey(),
    seriesId: integer("series_id")
      .notNull()
      .references(() => series.id, { onDelete: "restrict" }),
    // Empty = a test on the whole series. Otherwise = a test on a specific lesson in the same series
    lessonId: integer("lesson_id").references(() => lessons.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    instructions: text("instructions"),
    passPercent: integer("pass_percent").notNull().default(60),
    maxAttempts: integer("max_attempts"),
    cooldownMinutes: integer("cooldown_minutes").notNull().default(0),
    timeLimitMinutes: integer("time_limit_minutes"),
    shuffleQuestions: boolean("shuffle_questions").notNull().default(true),
    shuffleOptions: boolean("shuffle_options").notNull().default(true),
    feedbackMode: text("feedback_mode", { enum: FEEDBACK_MODES }).notNull().default("after_pass"),
    ...lifecycle,
    ...timestamps,
  },
  (t) => [index("tests_series_idx").on(t.seriesId), index("tests_lesson_idx").on(t.lessonId)],
);

export const QUESTION_TYPES = ["mcq", "true_false", "fill", "essay"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const questions = pgTable(
  "questions",
  {
    id: serial("id").primaryKey(),
    testId: integer("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "restrict" }),
    type: text("type", { enum: QUESTION_TYPES }).notNull(),
    prompt: text("prompt").notNull(),
    points: integer("points").notNull().default(1),
    // Fill-in: list of accepted answers
    acceptedAnswers: jsonb("accepted_answers").$type<string[]>(),
    // Essay: model answer for the grader only
    modelAnswer: text("model_answer"),
    // Explanation of the correct answer (shown according to the test's feedbackMode)
    explanation: text("explanation"),
    position: integer("position").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("questions_test_idx").on(t.testId, t.position)],
);

export const questionOptions = pgTable(
  "question_options",
  {
    id: serial("id").primaryKey(),
    questionId: integer("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    isCorrect: boolean("is_correct").notNull().default(false),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("question_options_question_idx").on(t.questionId)],
);
