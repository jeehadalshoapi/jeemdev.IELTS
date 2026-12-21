# How to organise my IELTS site (ielts.jeemdev.net)

Please follow these rules every time you add or change something on my site through the connector. This guide is also on the site as a hidden reference page: `ref-site-organization` (kind `reference`, section `hidden`, title "How the site is organised"). Read it again with `get_lesson` whenever you're unsure. When this guide changes, update that page too.

## 1. The study plan

My test is **IELTS Academic on Saturday 23 January 2027**. The plan (`set_plan`, `get_plan`) runs one day number per date: **Day 52 = Sun 20 Dec 2026 … Day 86 = Sat 23 Jan 2027** (Day N = 14 Dec + (N − 46) days). Work days are Sunday–Thursday (Workshop steps); Friday and Saturday are for tests (listening, speaking practice, full mocks).

Each plan day has its blocks in this order, each with a `section`:

| section | What | Time |
|---|---|---|
| `review` | Daily accuracy: spelling dictation until 30/30 three days in a row, then the grammar drill (a / an · he / she / it + s · no "had" for finished time); mock reviews | 10–15 min |
| `main` | A lesson, a listening test, speaking practice, a full mock, a timed essay | 15–170 min |
| `mastery` | Writing Workshop steps (section 3) | 8–15 min each |

- Use the `section` field. Don't start titles with "1 ·", "2 ·" or "3 ·": the site prints the section headings itself.
- Block ids are `d<day>b<n>` (`d53b1`, `d53b2` …). Never reuse an id.
- When a test or lesson for a block exists, put its `testId` / `lessonId` / `vocabularySetId` on the block. A block with a `testId` is ticked by itself when I submit that test, **on every day that links it**, so link each test from one block only. A block without a site task needs a clear `note` saying what to do.
- Vocabulary re-tests appear on the dashboard only when they are a block of the day.

## 2. Names, ids and pages

| Thing | Id | Title |
|---|---|---|
| Lesson | `day<N>-<topic>` e.g. `day25-cohesion` | the topic |
| Reference page | `ref-<topic>` e.g. `ref-guide-writing-task2` | the topic |
| Workshop page | `ws-…` (section 3) | e.g. `Q1 · Opinion · Free public transport` |
| Vocabulary set | `set-<N>` (number = N) | theme |
| Workshop test | — | `Workshop Q1 · Body 1`, `Workshop Task 1 · Table · comparison` |
| Task 1 report | — | `Task 1 report (20 min) · <what>` |
| Timed essay (week 4–5) | — | `Timed Task 2 · <type> · <topic>` |
| Full test | — | `Mock · <what>`; Cambridge book tests: `Book mock · <skill>` |
| Homework | — | `Homework · <what>` |

Test `kind`: homework = homework with a `dueDate`; practice = Workshop steps, drills and timed essays (no due date); full_mock = full tests.

### Where a page goes on the Lessons page

Every page has a `section` (required by `create_lesson`; change it with `update_lesson`). Top to bottom:

| `section` | Block | What goes there |
|---|---|---|
| `start` | Start here | `start-here` only, with `pinned: true` (also linked from the dashboard). Keep it up to date |
| `guides` | Review guides | `ref-guide-*`, with `order` 1–9 |
| `workshop` | Writing Workshop | `ws-guide` (order 0) and one page per workshop question (order 1–7) |
| `reviews` | Test reviews | one page per marked full mock (newest first by itself) |
| `progress` | My progress | `ref-progress-history`: add a row after every marked test (keep every row, sorted by day) |
| `history` | Course history (folded) | old day lessons, with a `group` such as `Foundation (Days 1–15)` |
| `hidden` | not shown | rules written for Claude (`ref-site-organization`, `ref-test-standard`) |

- **Replace, don't duplicate.** When a page is out of date or a copy, first merge anything useful from it into its replacement, then archive it: `update_lesson { id, changes: { archived: true, replacedBy: "<new id>" } }`. It leaves the Lessons page, stays readable with a "Replaced by" banner, and I can restore it. `list_lessons` leaves archived pages out (`includeArchived: true` shows them).
- Moving a page (`section`, `order`, `pinned`, `group`, `archived`) does not mark it "Updated".
- **Links:** lesson text can link pages of the site: `[Review guide 5](#/lesson/ref-guide-writing-task2)`, `[Workshop](#/workshop)`, `[My Mistakes](#/mistakes)`, `[plan](#/plan)`. Only `#/` links work (no outside websites).

### The exam (dashboard)

`get_exam` / `set_exam` hold the test name and date (the dashboard countdown), the target bands (6.5 overall, Writing 6.0), and my **current level** per skill. After every marked full test or mock, update `level` for that skill (`{ band, date, source }`). Don't use drills or single paragraphs for it.

## 3. Writing Workshop (the site does the counting)

Each Task 2 question is practised part by part: plan + introduction → Body 1 → Body 2 → conclusion → assembled essay. Each part repeats until you mark it passed; then the next part opens. The old mastery ladders (W, S, V, R, L, P) are **retired**: the site no longer shows them (`list_mastery` still lists them). Don't create tests for them.

| Chain (ladder) | Question page (lesson, section `workshop`) | Steps (id · kind) |
|---|---|---|
| `ws-q1` Q1 Opinion | `ws-t2-q1-opinion` | `ws-q1-plan` plan_intro · `ws-q1-body1` body1 · `ws-q1-body2` body2 · `ws-q1-conclusion` conclusion · `ws-q1-essay` assembled |
| `ws-q2` Q2 Discussion | `ws-t2-q2-discussion` | the same five, `ws-q2-…` |
| `ws-q3` Q3 Advantages vs disadvantages | `ws-t2-q3-adv-disadv` | the same five, `ws-q3-…` |
| `ws-q4` Q4 Two-part question | `ws-t2-q4-two-part` | the same five, `ws-q4-…` |
| `ws-q5` Q5 Positive or negative | `ws-t2-q5-pos-neg` | the same five, `ws-q5-…` |
| `ws-t1` Task 1 track | `ws-t1-overviews`, `ws-t1-comparisons` | `ws-t1-<visual>-overview` t1_overview · `ws-t1-<visual>-comparison` t1_comparison (visual = line, table, pies; the bar chart and the map are full 20-minute Task 1 reports in week 4, not steps) |

- Steps: `upsert_mastery_step` with `kind`, `order`, `passRule: { "claude": true }`, `lessonId` = the question page, `task` = the pass rule in one line. The method page is `ws-guide`.
- **One test per step**, with the step's `masteryStepId` (it can be made ahead of time: a test of a locked step stays off my to-do list until the step opens), kind `practice`, no due date:
  - plan_intro: `writing_task2` with `mode: "plan_intro"`, `planTimeMin: 3`, `introTimeMin: 7`, `introMinWords: 40`;
  - body1 / body2: `paragraph`, `structure: "PEEL"`, `minWords: 90`; conclusion: `paragraph`, `structure: "free"`, `minWords: 35`;
  - assembled: `writing_task2` essay (`mode: "essay"`). The site fills the box with my passed introduction, bodies and conclusion;
  - Task 1: `writing_task1` with the chart.
- **A part that does not pass is written again on the SAME test.** Every attempt is a version (v1, v2…), and every version stays on the question page. Don't make a new test for a retry.
- Later parts show my latest passed parts above the answer box (a Task 1 comparison shows its own visual's overview), so the prompt of a body or conclusion test only needs the question and what to write.
- **Marking:** `get_workshop { chain }` shows every version. Call `save_feedback` with **`passed: true` or `false`** against the rules below, and put the verdict and the one fix in the first lines of `summary` (the question page shows 3 lines). Without `passed` the version does not count, and the tool tells you so. Assembled essays also get `overallBand` and `criteria`.

| Step | Pass when… |
|---|---|
| Plan | ≤ 3 min · question type named · key words of every question written in the plan · thesis line written · 2 body ideas, each with an example |
| Introduction | ≤ 7 min · 40–55 words · no 3 words in a row copied from the question · thesis answers every question · position clear · ≤ 1 spelling mistake |
| Body paragraph | 90–130 words · topic sentence linked to the thesis · explanation · an example that supports the point · closing sentence linked to the question · ≤ 2 spelling mistakes · none of the grammar habits (a/an, he/she/it + s, no "had" for finished time) |
| Conclusion | 35–55 words · same position as the introduction · main reasons in new words · no new ideas · answers every question |
| Assembled essay | 260–300 words · band 6+ with Task Response 6+ |
| Task 1 introduction + overview | paraphrased introduction (no 3-word copies) · 2-sentence overview with 2–3 key features · no detailed numbers · correct unit words |
| Task 1 comparison paragraph | 70–100 words · at least 2 direct comparisons · correct figures with about / around · correct tenses · % for levels, percentage points for differences |

(The plan_intro step passes when both the plan and the introduction pass. Times are in `get_attempt` → drill.)

- **Plan blocks:** section `mastery`, title `Q1 Opinion · Body 1`, and the step's `testId`. The dashboard shows the next workshop step by itself.
- **Stuck rule:** 4 versions without a pass → a short mini-lesson on that part before the next version.
- **Later (owner's spec §8):** once Writing is 6+ in two timed tests in a row, the same workshop idea is used for Reading, Listening and Speaking.

## 4. Marking

- Mark with `get_latest_attempt` / `get_attempt`, then `save_feedback`. Give `overallBand` for full writing and speaking tasks, and `passed` for every Writing Workshop step (section 3).
- Put spelling, grammar and collocation slips in `mistakes` with `"addToLog": true`, so they reach My Mistakes. Never-again words are what the daily spelling dictations are made from.
- After a marked full test or mock: a row in `ref-progress-history`, the skill's `level` in `set_exam`, a review page in section `reviews`, and the "Where I stand" table on `start-here`.
- Use `update_word` / `record_vocab_result` only for flashcard self-tests done outside the site. Quizzes on the site log themselves.
- Speaking: since 21 Dec 2026 every recording is turned into text on the site (Whisper). `get_attempt` gives each recording its `transcript`, `wordsPerMinute` and pauses. Mark fluency, vocabulary and grammar from that text; you cannot hear my pronunciation, so say so instead of guessing a band for it.

## 5. Already set up, and what is still to make

**Done on 20 Dec 2026** (by Claude Code): `ws-guide` and the seven question pages; the six chains; all 25 Task 2 step tests and the 6 Task 1 step tests; the bar-chart and map Task 1 reports (Days 74 and 76); `ref-mastery` archived into `ws-guide`; the plan Days 52–86 with each test linked to its day.

**Done on 21 Dec 2026** (by Claude Code): the Claude connection card moved to ⚙ Settings (address, Connected / last used, Disconnect); speech-to-text for speaking recordings switched on.

**Still to make, the day before each** (and link it to its plan block):
- the Writing part of each full mock (Days 58, 65, 72, 79): `Book mock · Writing`, typed on the site in exam mode;
- the week 4 new-topic essays (Days 73–77): one per question type, 40 minutes, exam mode;
- the week 5 timed Task 1 + Task 2 (Days 80–82);
- a speaking test for the speaking practice days (Days 64 and 78), if I ask for one.
