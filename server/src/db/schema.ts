import type { AnswerKey, ExamInfo, Feedback, Lesson, LessonPlace, MasteryAttempt, MasteryStatus, MistakeCategory, PassRule, PlanBlock, TestContent, VocabWordRow } from '@ielts/shared';
import { sql } from 'drizzle-orm';
import { boolean, date, index, integer, jsonb, pgEnum, pgTable, primaryKey, real, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const testSkill = pgEnum('test_skill', ['reading', 'listening', 'writing', 'speaking', 'vocabulary', 'mixed']);
export const testKind = pgEnum('test_kind', ['homework', 'practice', 'full_mock']);
export const testStatus = pgEnum('test_status', ['assigned', 'archived']);
export const testSource = pgEnum('test_source', ['claude', 'manual']);
export const attemptStatus = pgEnum('attempt_status', ['in_progress', 'submitted', 'marked']);
export const attemptMode = pgEnum('attempt_mode', ['exam', 'practice']);
export const fileKind = pgEnum('file_kind', ['audio', 'image', 'recording']);

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
};

/** spec §3 "tests" */
export const tests = pgTable('tests', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  skill: testSkill('skill').notNull(),
  kind: testKind('kind').notNull().default('practice'),
  status: testStatus('status').notNull().default('assigned'),
  dueDate: date('due_date'),
  instructions: text('instructions'),
  /** the test body (parts, passage, questions) — no answers */
  content: jsonb('content').$type<TestContent>().notNull(),
  /** answers; never sent to the browser before the attempt is submitted */
  answerKey: jsonb('answer_key').$type<AnswerKey>().notNull(),
  /** version of the content format, for future changes */
  formatVersion: integer('format_version').notNull().default(1),
  source: testSource('source').notNull().default('manual'),
  ...timestamps
}, t => [
  index('tests_status_created_idx').on(t.status, t.createdAt)
]);

/** spec §3 "attempts" (plus mode and state: see comments) */
export const attempts = pgTable('attempts', {
  id: uuid('id').primaryKey().defaultRandom(),
  testId: uuid('test_id').notNull().references(() => tests.id, { onDelete: 'restrict' }),
  status: attemptStatus('status').notNull().default('in_progress'),
  /** exam = strict timer, no pause; practice = pause allowed */
  mode: attemptMode('mode').notNull().default('practice'),
  /** { questionId: value }, autosaved */
  answers: jsonb('answers').$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
  /** seconds per part id, plus "total" */
  timeSpentSec: jsonb('time_spent_sec').$type<Record<string, number>>().notNull().default(sql`'{"total":0}'::jsonb`),
  /** where I left off and my annotations: current part/question, flags, highlights, notes */
  state: jsonb('state').$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  submittedAt: timestamp('submitted_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  /** per-question correct/incorrect + reason, raw score, estimated band */
  autoScore: jsonb('auto_score').$type<Record<string, unknown>>(),
  /** Claude's marking (save_feedback) */
  feedback: jsonb('feedback').$type<Feedback>(),
  /** which devices touched the attempt */
  deviceLog: jsonb('device_log').$type<Array<Record<string, unknown>>>().notNull().default(sql`'[]'::jsonb`)
}, t => [
  index('attempts_test_idx').on(t.testId),
  index('attempts_status_idx').on(t.status, t.updatedAt)
]);

/** uploaded audio, images and speaking recordings (stored on disk under UPLOAD_DIR) */
export const files = pgTable('files', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: fileKind('kind').notNull(),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  sha256: text('sha256').notNull(),
  /** path relative to UPLOAD_DIR */
  storagePath: text('storage_path').notNull(),
  testId: uuid('test_id').references(() => tests.id, { onDelete: 'set null' }),
  attemptId: uuid('attempt_id').references(() => attempts.id, { onDelete: 'set null' }),
  /** speaking recordings: which question (item id) of the attempt this answers */
  itemId: text('item_id'),
  /** speaking recordings: length in seconds, as measured by the browser */
  durationSec: real('duration_sec'),
  /** speaking recordings (Phase 11): silences between speech longer than 3 s, the longest one, and time spent speaking (browser) */
  pausesOver3s: integer('pauses_over_3s'),
  longestPauseSec: real('longest_pause_sec'),
  speakingSec: real('speaking_sec'),
  /** speaking recordings: text from the speech-to-text server (whisper), when it is switched on */
  transcript: text('transcript'),
  transcriptStatus: text('transcript_status').$type<'pending' | 'done' | 'failed'>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, t => [
  index('files_test_idx').on(t.testId),
  index('files_attempt_idx').on(t.attemptId)
]);

/** login sessions; the cookie holds a random token, the table only its SHA-256 */
export const sessions = pgTable('sessions', {
  id: text('id').primaryKey(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  userAgent: text('user_agent'),
  ip: text('ip')
}, t => [
  index('sessions_expires_idx').on(t.expiresAt)
]);

/*
 * The single user's login, as changed on the Settings page (Phase 13). One row, id 1.
 * password_hash is used only while env_tag still matches ADMIN_PASSWORD_HASH: running
 * change-password.sh on the server (a new env hash) wins over a password set on the site.
 */
export const account = pgTable('account', {
  id: integer('id').primaryKey(),
  username: text('username'),
  passwordHash: text('password_hash'),
  envTag: text('env_tag'),
  passwordChangedAt: timestamp('password_changed_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

/* ---------- Claude connector (MCP) — OAuth 2.1, single user ---------- */

/** OAuth clients registered through dynamic client registration (RFC 7591), e.g. claude.ai */
export const oauthClients = pgTable('oauth_clients', {
  clientId: text('client_id').primaryKey(),
  clientName: text('client_name'),
  redirectUris: jsonb('redirect_uris').$type<string[]>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true })
});

/** access and refresh tokens; only their SHA-256 is stored. A refresh rotation keeps the same family. */
export const oauthTokens = pgTable('oauth_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: text('kind').$type<'access' | 'refresh'>().notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  clientId: text('client_id').notNull(),
  clientName: text('client_name'),
  scope: text('scope').notNull(),
  resource: text('resource').notNull(),
  familyId: uuid('family_id').notNull(),
  /** fingerprint of the password hash at issue time: changing the password ends every connection */
  passwordTag: text('password_tag').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true })
}, t => [
  index('oauth_tokens_family_idx').on(t.familyId),
  index('oauth_tokens_expires_idx').on(t.expiresAt)
]);

export type TestRow = typeof tests.$inferSelect;
export type AttemptRow = typeof attempts.$inferSelect;
export type FileRow = typeof files.$inferSelect;

/* ---------- study material (Phase 8): lessons, vocabulary bank, mistakes log ---------- */

/** a lesson or a permanent reference page; the whole lesson is in `document`, the columns are for lists */
export const lessons = pgTable('lessons', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  day: integer('day'),
  week: text('week'),
  skill: text('skill'),
  kind: text('kind').$type<'lesson' | 'reference'>().notNull().default('lesson'),
  document: jsonb('document').$type<Lesson>().notNull(),
  /** starred by the owner on the Lessons page (Phase 15); not part of the document, so Claude's rewrites keep it */
  favorite: boolean('favorite').notNull().default(false),
  favoritedAt: timestamp('favorited_at', { withTimezone: true }),
  /* where the page sits on the Lessons page (Phase 17); outside the document like the star */
  section: text('section').$type<LessonPlace>(),
  sortOrder: integer('sort_order'),
  pinned: boolean('pinned').notNull().default(false),
  group: text('lesson_group'),
  archived: boolean('archived').notNull().default(false),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  replacedBy: text('replaced_by'),
  ...timestamps
}, t => [
  index('lessons_day_idx').on(t.day)
]);

/* ---------- the owner's lesson folders (Phase 16): a lesson can be in several ---------- */
export const lessonFolders = pgTable('lesson_folders', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  color: text('color').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

export const lessonFolderItems = pgTable('lesson_folder_items', {
  folderId: uuid('folder_id').notNull().references(() => lessonFolders.id, { onDelete: 'cascade' }),
  lessonId: text('lesson_id').notNull().references(() => lessons.id, { onDelete: 'cascade' }),
  addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow()
}, t => [
  primaryKey({ columns: [t.folderId, t.lessonId] }),
  index('lesson_folder_items_lesson_idx').on(t.lessonId)
]);

export const vocabSets = pgTable('vocab_sets', {
  id: text('id').primaryKey(),
  number: integer('number'),
  theme: text('theme').notNull(),
  studyDay: integer('study_day'),
  words: jsonb('words').$type<VocabWordRow[]>().notNull(),
  ...timestamps
});

/** the self-test log ("Set 1, quiz 1: 4/7, weak: dwindle …") */
export const vocabResults = pgTable('vocab_results', {
  id: uuid('id').primaryKey().defaultRandom(),
  setId: text('set_id').notNull().references(() => vocabSets.id, { onDelete: 'cascade' }),
  quiz: integer('quiz'),
  date: date('date').notNull(),
  score: integer('score').notNull(),
  total: integer('total').notNull(),
  weakWords: jsonb('weak_words').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  attemptId: uuid('attempt_id').references(() => attempts.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, t => [
  index('vocab_results_set_idx').on(t.setId, t.date)
]);

/** misspelled words, grammar slips, reading traps; one row per wrong -> correct pair (pair_key) */
export const mistakes = pgTable('mistakes', {
  id: uuid('id').primaryKey().defaultRandom(),
  category: text('category').$type<MistakeCategory>().notNull(),
  wrong: text('wrong').notNull(),
  correct: text('correct').notNull(),
  pairKey: text('pair_key').notNull().unique(),
  rule: text('rule'),
  arabic: text('arabic'),
  source: jsonb('source').$type<{ date?: string; attemptId?: string; label?: string }>(),
  timesWrong: integer('times_wrong').notNull().default(1),
  neverAgain: boolean('never_again').notNull().default(false),
  /** correct daily reviews in a row */
  streak: integer('streak').notNull().default(0),
  status: text('status').$type<'active' | 'mastered'>().notNull().default('active'),
  lastReviewedOn: date('last_reviewed_on'),
  ...timestamps
}, t => [
  index('mistakes_category_idx').on(t.category, t.status)
]);

/* ---------- study plan (Phase 10) ---------- */
export const planDays = pgTable('plan_days', {
  day: integer('day').primaryKey(),
  date: date('date').notNull().unique(),
  title: text('title').notNull(),
  skill: text('skill'),
  notes: text('notes'),
  blocks: jsonb('blocks').$type<PlanBlock[]>().notNull().default(sql`'[]'::jsonb`),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

/* ---------- mastery ladders (Phase 12) ---------- */
export const masterySteps = pgTable('mastery_steps', {
  id: text('id').primaryKey(),
  ladder: text('ladder').notNull(),
  ladderTitle: text('ladder_title'),
  order: integer('step_order').notNull(),
  title: text('title').notNull(),
  task: text('task'),
  lessonId: text('lesson_id'),
  /** Writing Workshop step kind (Phase 18): plan_intro, body1, body2, conclusion, assembled, t1_overview, t1_comparison */
  kind: text('step_kind'),
  passRule: jsonb('pass_rule').$type<PassRule>().notNull(),
  status: text('status').$type<MasteryStatus>().notNull().default('locked'),
  /** scored / marked attempts of the step's tests, oldest first (one entry per attempt) */
  attempts: jsonb('attempts').$type<MasteryAttempt[]>().notNull().default(sql`'[]'::jsonb`),
  ...timestamps
}, t => [
  index('mastery_steps_ladder_idx').on(t.ladder, t.order)
]);

/* ---------- the exam (Phase 17): one row (id 1) with the test date, target bands and current level ---------- */
export const examSettings = pgTable('exam_settings', {
  id: integer('id').primaryKey(),
  data: jsonb('data').$type<Omit<ExamInfo, 'updatedAt'>>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});
