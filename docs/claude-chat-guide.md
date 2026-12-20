# How to organise my IELTS site (ielts.jeemdev.net)

Please follow these rules every time you add or change something on my site through the connector. First, save this whole guide on the site as a reference page with `create_lesson`: id `ref-site-organization`, kind `reference`, skill `general`, title "How the site is organised". Read it again with `get_lesson` whenever you're unsure.

## 1. Every study day has three sections

Each plan day (`set_plan`) has its blocks in this order, each with a `section`:

| section | What | Time |
|---|---|---|
| `review` | My Mistakes review (never-again first), then quiz yesterday's set and study today's set | 10–15 min |
| `main` | Today's lesson, then its homework | 15–30 min |
| `mastery` | ONE small task for my current step in a ladder | 10–15 min |

- Use the `section` field. Don't start titles with "1 ·", "2 ·" or "3 ·": the site prints the section headings itself.
- Block ids are `d<day>b<n>` (`d25b1`, `d25b2` …). Never reuse an id.
- Full-test days (mocks) can have only `main` blocks, plus `review`.
- When a test or lesson for a block exists, put its `testId` / `lessonId` / `vocabularySetId` on the block. A block with a `testId` is ticked by itself when I submit that test. A block without a site task needs a clear `note` saying what to do.
- **Set re-tests go on days 25, 30, 35, 40 and 45.** The site shows "re-test Sets …" on every day divisible by 5. Put the re-test block (section `review`) on those days, not on other days.

## 2. Names and ids

| Thing | Id | Title |
|---|---|---|
| Lesson | `day<N>-<topic>` e.g. `day25-cohesion` | the topic |
| Reference page | `ref-<topic>` e.g. `ref-writing-task2` | the topic |
| Vocabulary set | `set-<N>` (number = N) | theme |
| Main homework test | — | `Day <N> · <what>` |
| Mastery test | — | `Mastery <step> #<attempt> · <what>`, e.g. `Mastery W1 #2 · Plan + introduction` |
| Review / vocabulary quiz | — | `Review · Set <N> quiz` |
| Full test | — | `Mock · <what>` |

Test `kind`: homework = the `main` section, practice = `mastery` and `review`, full_mock = full tests. Only homework gets a `dueDate` (the plan day's date). Mastery tests have no due date, because they repeat until passed.

### Where a page goes on the Lessons page

Every page has a `section` (required by `create_lesson`; change it with `update_lesson`). Top to bottom:

| `section` | Block | What goes there |
|---|---|---|
| `start` | Start here | `start-here` only, with `pinned: true` (also linked from the dashboard). Keep it up to date |
| `guides` | Review guides | `ref-guide-*`, with `order` 1–9 |
| `workshop` | Writing Workshop | the method page and one page per workshop question |
| `reviews` | Test reviews | one page per marked full mock (newest first by itself) |
| `progress` | My progress | `ref-progress-history` |
| `history` | Course history (folded) | old day lessons, with a `group` such as `Foundation (Days 1–15)` |
| `hidden` | not shown | rules written for Claude (`ref-site-organization`, `ref-test-standard`) |

- **Replace, don't duplicate.** When a page is out of date or a copy, first merge anything useful from it into its replacement, then archive it: `update_lesson { id, changes: { archived: true, replacedBy: "<new id>" } }`. It leaves the Lessons page, stays readable with a "Replaced by" banner, and I can restore it. `list_lessons` leaves archived pages out (`includeArchived: true` shows them).
- Moving a page (`section`, `order`, `pinned`, `group`, `archived`) does not mark it "Updated".
- **Links:** lesson text can link pages of the site: `[Review guide 5](#/lesson/ref-guide-writing-task2)`, `[Workshop](#/workshop)`, `[My Mistakes](#/mistakes)`, `[plan](#/plan)`. Only `#/` links work (no outside websites).

### The exam (dashboard)

`set_exam` holds the test name and date (the dashboard countdown), the target bands, and my **current level** per skill. After every marked full test or mock, update `level` for that skill (`{ band, date, source }`). Don't use drills or single paragraphs for it.

## 3. Writing Workshop (the site does the counting)

Each Task 2 question is practised part by part: plan + introduction → Body 1 → Body 2 → conclusion → assembled essay. Each part repeats until you mark it passed; then the next part opens. The old mastery ladders (W, S, V, R, L, P) are **retired**: the site no longer shows them. Don't create tests for them.

| Chain (ladder) | Question page (lesson, section `workshop`) | Steps (id · kind) |
|---|---|---|
| `ws-q1` Q1 Opinion | `ws-t2-q1-opinion` | `ws-q1-plan` plan_intro · `ws-q1-body1` body1 · `ws-q1-body2` body2 · `ws-q1-conclusion` conclusion · `ws-q1-essay` assembled |
| `ws-q2` Q2 Discussion | `ws-t2-q2-discussion` | the same five, `ws-q2-…` |
| `ws-q3` Q3 Advantages vs disadvantages | `ws-t2-q3-adv-disadv` | the same five, `ws-q3-…` |
| `ws-q4` Q4 Two-part question | `ws-t2-q4-two-part` | the same five, `ws-q4-…` |
| `ws-q5` Q5 Positive / negative | `ws-t2-q5-pos-neg` | the same five, `ws-q5-…` |
| `ws-t1` Task 1 | `ws-t1-overviews`, `ws-t1-comparisons` | `ws-t1-<visual>-overview` t1_overview · `ws-t1-<visual>-comparison` t1_comparison (visual = line, table, pies; the bar chart and the map are full 20-minute Task 1 reports in week 4, not steps) |

- Steps: `upsert_mastery_step` with `kind`, `order` 1–5, `passRule: { "claude": true }`, `lessonId` = the question page, `task` = the pass rule in one line. The method page is `ws-guide` (section `workshop`, order 0).
- **One test per step**, with the step's `masteryStepId` (it can be made ahead of time: a test of a locked step stays off my to-do list until the step opens), kind `practice`, no due date, title `Workshop Q1 · Body 1`:
  - plan_intro: `writing_task2` with `mode: "plan_intro"`, `planTimeMin: 3`, `introTimeMin: 7`, `introMinWords: 40`;
  - body1 / body2: `paragraph`, `structure: "PEEL"`, `minWords: 90`; conclusion: `paragraph`, `structure: "free"`, `minWords: 35`;
  - assembled: `writing_task2` essay (`mode: "essay"`). The site fills the box with my passed introduction, bodies and conclusion;
  - Task 1: `writing_task1` with the chart.
- **A part that does not pass is written again on the SAME test.** Every attempt is a version (v1, v2…), and every version stays on the question page. Don't make a new test for a retry.
- Later parts show my latest passed parts above the answer box, so the prompt of a body or conclusion test only needs the question and what to write.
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
- After writing `ws-guide`, archive `ref-mastery` with `replacedBy: "ws-guide"`.

## 4. Marking

- Mark with `get_latest_attempt` / `get_attempt`, then `save_feedback`. Give `overallBand` for full writing and speaking tasks, and `passed` for every Writing Workshop step (section 3).
- Put spelling, grammar and collocation slips in `mistakes` with `"addToLog": true`, so they reach My Mistakes. Never-again words are what the daily spelling dictations are made from.
- Use `update_word` / `record_vocab_result` only for flashcard self-tests done outside the site. Quizzes on the site log themselves.

## 5. One-time set-up of the Writing Workshop

**Done on 20 Dec 2026** (by Claude Code): all of the below, every Task 2 test (25) and the Task 1 step tests (6) made ahead of time, the bar-chart and map reports, and the study plan Days 52–86 (20 Dec – 23 Jan) with each test linked to its day. Still to make when the time comes: the full mocks' Writing tests, the week 4 new-topic essays and the week 5 timed Task 1 + Task 2 (the day before each).


1. Write `ws-guide` (the method: plan → introduction → bodies → conclusion → assembled, the pass rules, how versions work) and the five question pages `ws-t2-q1-opinion` … `ws-t2-q5-pos-neg` (the question, what the essay must contain, the method for that type), all in section `workshop` (order 0–5), plus `ws-t1-overviews` and `ws-t1-comparisons` (order 6–7).
2. Create the chains in section 3 with `upsert_mastery_step` (the first step of each becomes active by itself), and the test of each first step.
3. Archive `ref-mastery` (`replacedBy: "ws-guide"`).
4. Check with `get_workshop` that every chain shows its current step and its test, then tell me what you created in a short list.
