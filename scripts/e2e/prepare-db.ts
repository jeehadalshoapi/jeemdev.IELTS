// Fresh database for browser checks: the sample reading test, a listening drill (with transcript, read aloud), a writing task,
// for Phase 6 a chart gallery, a Task 2 plan + introduction drill and a speaking test, and for Phase 7 finished
// attempts over two weeks (reading, listening, a Task 2 essay), two of them with Claude's feedback.
//   npx tsx scripts/e2e/prepare-db.ts        (writes .data/e2e/ids.json)
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { eq } from 'drizzle-orm';
import { exampleTestForType } from '../../shared/src';
import { createAttempt, saveAttempt } from '../../server/src/attempts/service';
import { openDatabase } from '../../server/src/db/client';
import { attempts } from '../../server/src/db/schema';
import { FileStore } from '../../server/src/files/store';
import { sanitizeSvg } from '../../server/src/files/svg';
import { recordMasteryAttempt, upsertSteps } from '../../server/src/study/mastery';
import { setPlan } from '../../server/src/study/plan';
import { addMistakes, recordVocabResult, saveLesson, updateLesson, upsertVocabSet } from '../../server/src/study/store';
import { setExam } from '../../server/src/study/exam';
import { seedSample } from '../../server/src/seed';
import { createTest } from '../../server/src/tests/repository';

rmSync('.data/e2e', { recursive: true, force: true });
mkdirSync('.data/e2e', { recursive: true });
const d = await openDatabase({ pgliteDir: '.data/e2e/pglite' });
await d.migrate();
await seedSample(d.db);
const listening = await createTest(d.db, { ...exampleTestForType('form_completion'), title: 'Listening drill — Hotel booking', timeLimitMin: 10 }, { source: 'claude' });
const writing = await createTest(d.db, { ...exampleTestForType('writing_task1'), title: 'Writing Task 1 — City temperatures', kind: 'homework', dueDate: '2026-12-31' }, { source: 'claude' });

// Phase 6: every Task 1 chart type, the Task 2 plan + introduction drill, and a speaking test
const task1 = (id: string, charts: unknown[]) => ({ id: `part-${id}`, title: `Task 1 — ${id}`, questionGroups: [{ id, type: 'writing_task1', prompt: `The ${id} below shows information. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.`, charts }] });
const gallery = await createTest(d.db, {
  title: 'Chart gallery (e2e)', skill: 'writing', kind: 'practice',
  parts: [
    task1('line', [{ chartType: 'line', title: 'Average temperature in three cities', unit: '°C', xLabel: 'Month', yLabel: 'Temperature (°C)', labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'], series: [
      { name: 'London', values: [5, 6, 9, 12, 15, 18] }, { name: 'Cairo', values: [14, 16, 19, 23, 27, 29] }, { name: 'Moscow', values: [-7, -6, null, 6, 13, 17] }] }]),
    task1('bars', [
      { chartType: 'bar', title: 'Visitors to three museums', unit: 'thousands', labels: ['2019', '2020', '2021', '2022'], series: [
        { name: 'Science', values: [420, 180, 260, 390] }, { name: 'History', values: [310, 120, 200, 330] }, { name: 'Art', values: [150, 60, 110, 170] }] },
      { chartType: 'bar', orientation: 'horizontal', stacked: true, title: 'How students travel to school', unit: '%', labels: ['Walk', 'Bicycle', 'Bus', 'Car', 'Train'], series: [
        { name: '2000', values: [30, 10, 25, 25, 10] }, { name: '2020', values: [22, 18, 30, 20, 10] }] }]),
    task1('pie', [{ chartType: 'pie', title: 'Electricity sources', unit: '%', pies: [
      { title: '1990', slices: [{ label: 'Coal', value: 52 }, { label: 'Gas', value: 23 }, { label: 'Nuclear', value: 17 }, { label: 'Renewables', value: 8 }] },
      { title: '2020', slices: [{ label: 'Coal', value: 18 }, { label: 'Gas', value: 35 }, { label: 'Nuclear', value: 16 }, { label: 'Renewables', value: 31 }] }] }]),
    task1('process', [{ chartType: 'process', title: 'How glass bottles are recycled', cyclic: true, steps: [
      { label: 'Collection', detail: 'bottles are taken to a collection point' }, { label: 'Sorting', detail: 'by colour' }, { label: 'Cleaning' },
      { label: 'Melting', detail: 'at 1,500°C' }, { label: 'Moulding', detail: 'into new bottles' }] },
      { chartType: 'table', title: 'Bottles recycled per year', unit: 'millions', columns: ['Country', '2010', '2020'], rows: [['Spain', 120, 210], ['Italy', 140, 260], ['Greece', 30, 75]] }]),
    task1('maps', [{ chartType: 'map', title: 'Riverside village', maps: [
      { title: '1995', features: [{ label: 'River', shape: 'water', x: 50, y: 88, width: 100, height: 14 }, { label: 'Main Road', shape: 'road', x: 50, y: 50 }, { label: 'Farm', shape: 'area', x: 25, y: 25, width: 34, height: 30 }, { label: 'Houses', shape: 'building', x: 72, y: 28, width: 18, height: 14 }, { label: 'Forest', shape: 'trees', x: 75, y: 70, width: 30, height: 16 }] },
      { title: 'Today', features: [{ label: 'River', shape: 'water', x: 50, y: 88, width: 100, height: 14 }, { label: 'Main Road', shape: 'road', x: 50, y: 50 }, { label: 'Shopping centre', shape: 'building', x: 25, y: 25, width: 30, height: 22 }, { label: 'Houses', shape: 'building', x: 72, y: 28, width: 18, height: 14 }, { label: 'Car park', shape: 'area', x: 75, y: 70, width: 30, height: 16 }, { label: 'Bus stop', shape: 'point', x: 45, y: 42 }] }] }])
  ]
}, { source: 'claude' });
const drill = await createTest(d.db, { ...exampleTestForType('writing_task2'), title: 'Task 2 drill (e2e)', kind: 'homework' }, { source: 'claude' });
const p1 = exampleTestForType('speaking_part1'), p2 = exampleTestForType('speaking_part2');
const speaking = await createTest(d.db, {
  title: 'Speaking practice (e2e)', skill: 'speaking', kind: 'practice',
  parts: [
    { ...(p1.parts[0] as object), id: 'sp1', title: 'Part 1' } as never,
    { ...(p2.parts[0] as object), id: 'sp2', title: 'Part 2' } as never
  ]
}, { source: 'claude' });
// Phase 7: finished attempts spread over two weeks (for the progress charts), two of them marked by Claude
const SAMPLE = '5a3f6c1e-0000-4000-8000-000000000001';
const daysAgo = (n: number) => new Date(Date.now() - n * 86400_000);
async function finished(testId: string, answers: Record<string, unknown>, ago: number, feedback?: Record<string, unknown>): Promise<string> {
  const id = await createAttempt(d.db, testId, 'practice');
  await saveAttempt(d.db, id, { answers }, 'e2e', { submit: true });
  await d.db.update(attempts).set({
    startedAt: daysAgo(ago + 0.02), submittedAt: daysAgo(ago), updatedAt: daysAgo(ago), timeSpentSec: { total: 900 + ago * 20 },
    ...(feedback ? { feedback: { ...feedback, savedAt: daysAgo(ago - 0.05).toISOString() } as never, status: 'marked' as const } : {})
  }).where(eq(attempts.id, id));
  return id;
}
/** the sample reading test with these questions right and the rest wrong */
const KEY: Record<string, string | string[]> = { q1: 'iii', q2: 'i', q3: 'v', q4: 'iv', q5: 'vi', q6: 'TRUE', q7: 'NOT GIVEN', q8: 'FALSE', q9: 'FALSE', q10: 'B', q11: 'register', q12: 'permit', q13: 'roofs', q14: 'wild', q15: ['A', 'C'], q17: 'colony collapse disorder' };
const WRONG: Record<string, string | string[]> = { q1: 'ii', q2: 'iv', q3: 'i', q4: 'v', q5: 'ii', q6: 'FALSE', q7: 'FALSE', q8: 'TRUE', q9: 'NOT GIVEN', q10: 'C', q11: 'record', q12: 'permitt', q13: 'gardens', q14: 'native', q15: ['A', 'D'], q17: 'the colony collapse disorder problem' };
const reading = (right: string[]) => Object.fromEntries(Object.keys(KEY).map(q => [q, right.includes(q) ? KEY[q]! : WRONG[q]!]));
const r1 = ['q1', 'q2', 'q6', 'q10', 'q11'];
await finished(SAMPLE, reading(r1), 13);
await finished(SAMPLE, reading([...r1, 'q3', 'q7', 'q13']), 9);
await finished(SAMPLE, reading([...r1, 'q3', 'q7', 'q13', 'q4', 'q8', 'q14']), 6);
await finished(SAMPLE, reading([...r1, 'q3', 'q7', 'q13', 'q4', 'q8', 'q14', 'q5', 'q9']), 3);
const readingMarked = await finished(SAMPLE, reading([...r1, 'q3', 'q13', 'q4', 'q8', 'q14', 'q5', 'q9', 'q12', 'q15']), 1, {
  overallBand: 7,
  summary: 'A strong attempt: **16 of 17** on the headings, summary and multiple choice.\n\nTwo things cost you marks:\n- the word limit on question 17\n- a NOT GIVEN trap on question 7',
  mistakes: [
    { questionId: 'q17', yourAnswer: 'the colony collapse disorder problem', correct: 'colony collapse disorder', explanation: 'Five words where the limit is **NO MORE THAN THREE WORDS**: marked wrong even though the idea is right.', category: 'word limit' },
    { questionId: '7', yourAnswer: 'FALSE', correct: 'NOT GIVEN', explanation: 'The passage says where losses were *reported*, not where the problem was first found.', category: 'reading trap' },
    { explanation: 'You spent 11 minutes on the matching headings. Aim for 8.', category: 'timing' }
  ],
  nextSteps: ['Count the words of every gap answer before moving on.', 'Do the NOT GIVEN drill on the dashboard.'],
  strengths: ['Fast and accurate on True / False / Not Given', 'No spelling mistakes this time']
});
await finished(listening.id, { q1: 'Mitchel', q2: '07700 900123' }, 10);
await finished(listening.id, { q1: 'Mitchell', q2: '07700 900123' }, 4);

const essayTest = await createTest(d.db, {
  title: 'Writing Task 2 — Parks or roads (e2e)', skill: 'writing', kind: 'homework',
  parts: [{ id: 'task2', title: 'Task 2', questionGroups: [{ id: 'essay', type: 'writing_task2', prompt: 'Some people think cities should spend money on parks rather than on roads. To what extent do you agree or disagree?' }] }]
}, { source: 'claude' });
const ESSAY = 'Nowadays many people think that goverments should spend more money on parks than roads. I completely agree with this opinion because parks improve our health and they make cities more beautiful.\n\nFirstly, parks give people a place to do exercise. Many graduates can not find job because of leak of experiance, but they can at least walk in a park for free. In addition, trees clean the air.\n\nIn conclusion, I believe parks is more important than roads.';
const CORRECTED = 'Nowadays many people think that governments should spend more money on parks than on roads. I completely agree with this opinion because parks improve our health and make cities more beautiful.\n\nFirstly, parks give people a place to exercise. Many young people cannot afford a gym, but they can at least walk in a park for free. In addition, trees clean the air.\n\nIn conclusion, I believe parks are more important than roads.';
await finished(essayTest.id, { essay: ESSAY }, 11, { overallBand: 5.5, summary: 'A clear position but too short.', mistakes: [{ questionId: 'essay', explanation: 'Under 250 words.', category: 'task response' }] });
await finished(essayTest.id, { essay: ESSAY }, 7, { overallBand: 6, summary: 'Better paragraphing.', mistakes: [{ questionId: 'essay', yourAnswer: 'goverments', correct: 'governments', explanation: 'Spelling.', category: 'spelling' }] });
const writingMarked = await finished(essayTest.id, { essay: ESSAY }, 2, {
  overallBand: 6.5,
  criteria: { TR: 6, CC: 6.5, LR: 6.5, GRA: 6 },
  summary: 'Your position is clear from the first paragraph and you keep to it. The essay is **too short** (about 90 words), so Task Response cannot go above 6.',
  mistakes: [
    { questionId: 'essay', yourAnswer: 'goverments', correct: 'governments', explanation: 'One of your "never again" words.', category: 'spelling' },
    { questionId: 'essay', yourAnswer: 'experiance', correct: 'experience', explanation: 'experi-ENCE, like science and evidence.', category: 'spelling' },
    { questionId: 'essay', yourAnswer: 'can not find job because of leak of', correct: 'cannot find a job because of a lack of', explanation: '*cannot* is one word; *job* needs an article; *leak* means water escaping.', category: 'grammar' },
    { questionId: 'essay', yourAnswer: 'parks is', correct: 'parks are', explanation: 'Plural subject, plural verb.', category: 'grammar' }
  ],
  correctedText: CORRECTED,
  nextSteps: ['Write at least 260 words: plan 4 paragraphs of about 65 words.', 'Add the spelling words to your daily review.']
});

// Phase 8: lessons, a vocabulary set with a self-test, a mistakes log
await saveLesson(d.db, {
  id: 'day23-band-6-7-8', day: 23, week: 'writing', title: 'What separates band 6, 7 and 8', skill: 'writing', summary: 'Task Response, Coherence, Lexis and Grammar at three levels.',
  sections: [
    { heading: 'The one-line difference', markdown: 'Band 6 answers the topic. Band 7 answers **the exact question**. Band 8 does it with precision:\n- a clear position in the introduction\n- every paragraph supports it' },
    { heading: 'Band descriptors', table: { header: ['', 'Band 6', 'Band 7', 'Band 8'], rows: [['Task Response', 'relevant, some parts unclear', 'clear position throughout', 'fully developed'], ['Lexical Resource', 'adequate range', 'less common items', 'wide range, natural']] } },
    { heading: 'Same paragraph at three levels', examples: [{ label: 'Band 6', text: 'Parks is good for health because people can walk there.', notes: ['grammar slip', 'vague reason'] }, { label: 'Band 8', text: 'Green spaces encourage regular exercise, which reduces the burden on public health systems.' }] },
    { tip: 'Before writing, underline the **question words** and answer exactly those.' }
  ],
  relatedTestIds: [essayTest.id], vocabularySetIds: ['set-3']
}, 'create');
await saveLesson(d.db, { id: 'tfng-rules', kind: 'reference', title: 'True / False / Not Given rules', skill: 'reading', summary: 'How to decide in under a minute.', sections: [{ markdown: '1. Find the topic words\n2. Compare the claim, not the words\n3. No information = NOT GIVEN' }, { tip: '*many* ≠ *most*' }] }, 'create');
await upsertVocabSet(d.db, {
  id: 'set-3', number: 3, theme: 'Good and bad effects', studyDay: 23, words: [
    { word: 'mitigate', pos: 'v', arabic: 'يخفف (من حدة)', meaning: 'make less severe', opposite: 'aggravate', trap: 'mitigate risks/effects; alleviate pain/poverty', example: 'Trees can mitigate the effects of heat.' },
    { word: 'alleviate', pos: 'v', arabic: 'يخفف', meaning: 'make pain or a problem less', opposite: 'worsen', example: 'Aid alleviated poverty.' },
    { word: 'exacerbate', pos: 'v', arabic: 'يفاقم', meaning: 'make worse', opposite: 'ease', example: 'Traffic exacerbates pollution.' },
    { word: 'detrimental', pos: 'adj', arabic: 'ضار', meaning: 'harmful', opposite: 'beneficial', example: 'Noise is detrimental to sleep.' }
  ]
});
await upsertVocabSet(d.db, { id: 'set-1', number: 1, theme: 'Change and trends', studyDay: 18, words: [{ word: 'dwindle', meaning: 'become smaller' }, { word: 'proliferate', meaning: 'increase rapidly' }, { word: 'unprecedented', meaning: 'never done before' }] });
await recordVocabResult(d.db, { setId: 'set-1', quiz: 1, date: '2026-11-17', score: 4, total: 7, weakWords: ['dwindle', 'proliferate'] });
await addMistakes(d.db, [
  { category: 'spelling', wrong: 'experiance', correct: 'experience', rule: 'experi-ence, like science and evidence.', timesWrong: 3 },
  { category: 'spelling', wrong: 'goverment', correct: 'government', rule: 'govern + ment', timesWrong: 2 },
  { category: 'spelling', wrong: 'enviroment', correct: 'environment', rule: 'environ + ment' },
  { category: 'grammar', wrong: 'parks is', correct: 'parks are', rule: 'plural subject, plural verb' },
  { category: 'capitals', wrong: 'english', correct: 'English', rule: 'Languages take a capital.' },
  { category: 'reading_trap', wrong: 'most', correct: 'many', rule: 'many ≠ most' }
]);

// Phase 9: a writing homework with a full Task 2 (plan box) and a sentence-rewrite task
const writing9 = await createTest(d.db, {
  title: 'Writing homework (e2e Phase 9)', skill: 'writing', kind: 'homework',
  parts: [
    { id: 'w9a', title: 'Task 2', questionGroups: [{ id: 'essay9', type: 'writing_task2', prompt: 'Some people think cities should spend money on parks rather than on roads. To what extent do you agree or disagree?' }] },
    { id: 'w9b', title: 'Repair', questionGroups: [{ id: 'rw9', type: 'sentence_rewrite', instructions: 'Rewrite each sentence at band 7+.', items: [
      { id: 'r1', number: 1, text: 'Many graduates can not find job because of leak of experience.' },
      { id: 'r2', number: 2, text: 'Government should to invest more money for public transport.' }] }] }
  ],
  answerKey: { r1: { modelAnswer: 'Many graduates cannot find a job because they lack experience.' }, r2: { modelAnswer: 'The government should invest more in public transport.' } }
}, { source: 'claude' });

// Phase 10: a listening map drawn from data, a diagram uploaded as SVG, a study plan around today
const store = new FileStore(d.db, '.data/e2e/uploads');
const diagram = sanitizeSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><rect x="20" y="40" width="120" height="80" rx="8" fill="#cde2fb" stroke="#1c5cab"/><text x="80" y="85" text-anchor="middle" font-size="16">Tank</text><path d="M140 80 H260" stroke="#333" stroke-width="3"/><circle cx="300" cy="80" r="40" fill="#fde9e4" stroke="#c4320a"/><text x="300" y="86" text-anchor="middle" font-size="16">A</text><text x="200" y="70" text-anchor="middle" font-size="14">B</text><script>alert(1)</script></svg>');
const svgFile = await store.save({ data: new TextEncoder().encode(diagram.svg), originalName: 'solar-heater.svg', mimeType: 'image/svg+xml', kind: 'image' });
const mapTest = await createTest(d.db, {
  title: 'Listening — Campus map (e2e Phase 10)', skill: 'listening', kind: 'practice',
  parts: [{
    id: 'm1', title: 'Part 2', readingTimeSec: 0,
    transcript: '[pause 4]\nGuide: Welcome to the campus. [pause 3] Guide: The library is the building marked A, next to the main entrance.',
    questionGroups: [
      { id: 'mg', type: 'map_labelling', instructions: 'Label the map. Write the correct letter, A–C.', map: { title: 'Campus', features: [
        { label: 'Main entrance', shape: 'building', x: 50, y: 85, width: 24, height: 8 }, { label: 'Lake', shape: 'water', x: 20, y: 30, width: 26, height: 18 },
        { label: 'A', shape: 'point', x: 62, y: 70 }, { label: 'B', shape: 'point', x: 30, y: 60 }, { label: 'C', shape: 'point', x: 75, y: 25 }] },
        options: [{ label: 'A' }, { label: 'B' }, { label: 'C' }], questions: [{ id: 'q1', number: 1, text: 'Library' }, { id: 'q2', number: 2, text: 'Café' }] },
      { id: 'dg', type: 'diagram_labelling', instructions: 'Label the diagram. ONE WORD.', imageUrl: svgFile.url, wordLimit: { maxWords: 1 }, questions: [{ id: 'q3', number: 3, text: 'A: ______' }] }
    ]
  }],
  answerKey: { q1: { accept: ['A'] }, q2: { accept: ['B'] }, q3: { accept: ['collector'] } }
}, { source: 'claude' });
const iso = (n: number) => { const x = new Date(Date.now() + n * 86400_000); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
await setPlan(d.db, { days: [
  { day: 24, date: iso(-1), title: 'Thesis precision', skill: 'writing', blocks: [{ id: 'd24b1', title: 'Set 3 flashcards', minutes: 10, vocabularySetId: 'set-3' }, { id: 'd24b2', title: 'Old essay', status: 'done' }] },
  { day: 25, date: iso(0), title: 'Band 6, 7 and 8', skill: 'writing', notes: 'Two 15-minute blocks.', blocks: [
    { id: 'd25b1', title: 'Lesson: what separates band 6, 7 and 8', minutes: 15, lessonId: 'day23-band-6-7-8' },
    { id: 'd25b2', title: 'Writing homework', minutes: 40, testId: writing9.id },
    { id: 'd25b3', title: 'Campus map listening', minutes: 10, testId: mapTest.id }] },
  { day: 26, date: iso(1), title: 'Coherence', blocks: [
    { id: 'd26b1', title: 'Mistakes log review', minutes: 10, section: 'review' }, { id: 'd26b2', title: 'Lesson: linking words', minutes: 20, section: 'main' },
    { id: 'd26b3', title: 'W1 introduction drill', minutes: 15, section: 'mastery' }] }
] });

// Phase 14: older lessons with plan dates, for the Lessons filters (time, skill, study week, day range, sort)
const l14 = (id: string, day: number | null, week: string, skill: string, title: string, kind = 'lesson') =>
  saveLesson(d.db, { id, ...(day !== null ? { day } : {}), week, skill, kind, title, summary: `${title} (e2e).`, sections: [{ markdown: 'Text.' }] }, 'create');
await l14('day3-tfng', 3, 'foundation', 'reading', 'Reading: skim, scan and T/F/NG');
await l14('day9-speaking-part1', 9, 'foundation', 'speaking', 'Speaking Part 1 (A-R-E)');
await l14('day16-reading-baseline', 16, 'reading', 'reading', 'Reading baseline: full test');
await l14('ref-speaking', null, 'speaking', 'speaking', 'Speaking: Part 1 answers and the Part 2 talk', 'reference');
await setPlan(d.db, { days: [
  { day: 3, date: iso(-40), title: 'Skim, scan, T/F/NG', skill: 'reading', blocks: [{ id: 'd3b1', title: 'Lesson 3', status: 'done', lessonId: 'day3-tfng' }] },
  { day: 9, date: iso(-34), title: 'Speaking Part 1', skill: 'speaking', blocks: [{ id: 'd9b1', title: 'Lesson', status: 'done', lessonId: 'day9-speaking-part1' }] },
  { day: 16, date: iso(-20), title: 'Reading baseline', skill: 'reading', blocks: [{ id: 'd16b1', title: 'Full test', status: 'done', lessonId: 'day16-reading-baseline' }] },
  { day: 23, date: iso(-2), title: 'Band 6, 7 and 8', skill: 'writing', blocks: [{ id: 'd23b1', title: 'Lesson', status: 'done', lessonId: 'day23-band-6-7-8' }] }
] });

// Phase 12: mastery ladders (W with one pass so far, S spelling with a dictation test), an attempt to discard
await upsertSteps(d.db, [
  { id: 'w1-introduction', ladder: 'W', ladderTitle: 'Writing, one part at a time', order: 1, title: 'W1 Introduction', task: '5-min plan + 2-sentence introduction', lessonId: 'day23-band-6-7-8', passRule: { minBand: 7, inARow: 2 } },
  { id: 'w2-body', ladder: 'W', order: 2, title: 'W2 Body paragraph', task: 'One PEEL paragraph', passRule: { minBand: 7, inARow: 2 } },
  { id: 'w3-conclusion', ladder: 'W', order: 3, title: 'W3 Conclusion', passRule: { minBand: 7, inARow: 2 } },
  { id: 's1-spelling', ladder: 'S', ladderTitle: 'Spelling and sentences', order: 1, title: 'S1 Spelling dictation', passRule: { minPercent: 90, inARow: 2 } },
  { id: 's2-cast', ladder: 'S', order: 2, title: 'S2 CAST correction', passRule: { minBand: 7, inARow: 2 } }
]);
const w1Drill = await createTest(d.db, { ...exampleTestForType('writing_task2'), title: 'W1 introduction drill (e2e)', kind: 'practice', masteryStepId: 'w1-introduction' }, { source: 'claude' });
const w1Done = await finished(w1Drill.id, { w1: { plan: 'parks > roads: health, beauty', introduction: 'Some argue that city budgets should favour parks over roads. I strongly agree, as green spaces improve health and well-being.' } }, 1, { overallBand: 7, summary: 'Clear position.' });
await recordMasteryAttempt(d.db, w1Done);
const dictation = await createTest(d.db, {
  title: 'Spelling dictation (e2e Phase 12)', skill: 'vocabulary', kind: 'practice', masteryStepId: 's1-spelling',
  parts: [{ id: 'sp', title: 'Spelling', questionGroups: [{ id: 'dg', type: 'dictation', instructions: 'Type the word you hear.', items: [
    { id: 'd1', number: 1, say: 'experience', sentence: 'Many graduates lack practical experience.' }, { id: 'd2', number: 2, say: 'government' }, { id: 'd3', number: 3, say: 'environment', sentence: 'Trees protect the environment.' }] }] }],
  answerKey: { d1: { accept: ['experience'] }, d2: { accept: ['government'] }, d3: { accept: ['environment'] } }
} as never, { source: 'claude' });
const abandoned = await createTest(d.db, { ...exampleTestForType('tfng'), title: 'Started by mistake (e2e)' }, { source: 'claude' });
const abandonedAttempt = await createAttempt(d.db, abandoned.id, 'exam');
await saveAttempt(d.db, abandonedAttempt, { answers: { q1: 'TRUE' } }, 'e2e');

// Phase 17: the Lessons page sections (a pinned "Start here", guides in a manual order, Course history with groups,
// a hidden page, an archived duplicate, one page not sorted yet), the exam (countdown, level, target), a busy day
await saveLesson(d.db, { id: 'start-here', section: 'start', pinned: true, kind: 'reference', skill: 'general', title: 'Start here', summary: 'Test date, this week, top mistakes.', sections: [{ markdown: 'Read me first. Then open the [Writing Workshop](#/workshop).' }] }, 'create');
await saveLesson(d.db, { id: 'ref-site-organization', section: 'hidden', kind: 'reference', title: 'How the site is organised', sections: [{ markdown: 'Rules for Claude.' }] }, 'create');
await updateLesson(d.db, 'ref-speaking', { section: 'guides', order: 1 });
await updateLesson(d.db, 'tfng-rules', { section: 'guides', order: 2 });
await updateLesson(d.db, 'day3-tfng', { section: 'history', group: 'Foundation (Days 1–15)' });
await updateLesson(d.db, 'day9-speaking-part1', { section: 'history', group: 'Foundation (Days 1–15)' });
await updateLesson(d.db, 'day23-band-6-7-8', { section: 'history', group: 'Writing week (Days 23–27)' });
// day16-reading-baseline stays without a section: it shows under "Not sorted yet"
await saveLesson(d.db, { id: 'day3-tfng-copy', section: 'history', group: 'Foundation (Days 1–15)', day: 3, week: 'foundation', skill: 'reading', title: 'Reading: T/F/NG (second copy)', summary: 'Duplicate of Day 3.', sections: [{ markdown: 'Old copy.' }] }, 'create');
await updateLesson(d.db, 'day3-tfng-copy', { archived: true, replacedBy: 'day3-tfng' });
await setExam(d.db, { name: 'IELTS Academic', testDate: iso(34), targets: { overall: 6.5, writing: 6 },
  level: { reading: { band: 6.5, date: iso(-34), source: 'Full test 2' }, listening: { band: 6.5, date: iso(-38) }, writing: { band: 5.5, date: iso(-9) } } });
await setPlan(d.db, { days: [
  { day: 25, date: iso(0), title: 'Band 6, 7 and 8', skill: 'writing', notes: 'Two 15-minute blocks.', blocks: [
    { id: 'd25b1', title: 'Lesson: what separates band 6, 7 and 8', minutes: 15, lessonId: 'day23-band-6-7-8', section: 'main' },
    { id: 'd25b2', title: 'Writing homework', minutes: 40, testId: writing9.id, section: 'main' },
    { id: 'd25b3', title: 'Campus map listening', minutes: 10, testId: mapTest.id, section: 'main' },
    { id: 'd25b4', title: 'Spelling dictation', minutes: 10, section: 'review', note: 'Never-again words.' },
    { id: 'd25b5', title: 'Grammar drill', minutes: 10, section: 'review' },
    { id: 'd25b6', title: 'Q1 Opinion: Body 1', minutes: 20, section: 'mastery' }] }
] });

// Phase 18: the Writing Workshop. Q1: plan + introduction v1 not passed, v2 passed, Body 1 open (its test ready);
// Q2: nothing written yet. The old ladders above (no step kinds) must not show on the Workshop page.
await saveLesson(d.db, { id: 'ws-t2-q1-opinion', section: 'workshop', order: 1, kind: 'reference', skill: 'writing', title: 'Q1 · Opinion · Free public transport',
  summary: 'To what extent do you agree or disagree?', sections: [{ heading: 'The question', markdown: '*Some people believe that the best way to reduce traffic in cities is to make public transport free for everyone. To what extent do you agree or disagree?*' }, { heading: 'What the essay must contain', markdown: 'A clear position in the introduction, every body paragraph and the conclusion.' }] }, 'create');
await saveLesson(d.db, { id: 'ws-t2-q2-discussion', section: 'workshop', order: 2, kind: 'reference', skill: 'writing', title: 'Q2 · Discussion · Academic vs practical skills', sections: [{ markdown: 'Discuss both views and give your own opinion.' }] }, 'create');
const wsStep = (ladder: string, title: string, lessonId: string) => (id: string, order: number, kind: string, stepTitle: string, task?: string) =>
  ({ id, ladder, ladderTitle: title, order, title: stepTitle, kind, lessonId, passRule: { claude: true }, ...(task ? { task } : {}) });
const q1 = wsStep('ws-q1', 'Q1 Opinion', 'ws-t2-q1-opinion'), q2 = wsStep('ws-q2', 'Q2 Discussion', 'ws-t2-q2-discussion');
await upsertSteps(d.db, [
  q1('ws-q1-plan', 1, 'plan_intro', 'Plan + introduction', 'Plan ≤ 3 min · introduction 40–55 words'), q1('ws-q1-body1', 2, 'body1', 'Body 1', '90–130 words, PEEL'),
  q1('ws-q1-body2', 3, 'body2', 'Body 2'), q1('ws-q1-conclusion', 4, 'conclusion', 'Conclusion'), q1('ws-q1-essay', 5, 'assembled', 'Assembled essay'),
  q2('ws-q2-plan', 1, 'plan_intro', 'Plan + introduction'), q2('ws-q2-body1', 2, 'body1', 'Body 1')
]);
const q1Prompt = 'Some people believe that the best way to reduce traffic in cities is to make public transport free for everyone. To what extent do you agree or disagree?';
const wsPlan = await createTest(d.db, { title: 'Workshop Q1 · Plan + introduction', skill: 'writing', kind: 'practice', masteryStepId: 'ws-q1-plan',
  parts: [{ id: 'p1', title: 'Task 2', questionGroups: [{ id: 'w1', type: 'writing_task2', prompt: q1Prompt, mode: 'plan_intro', planTimeMin: 3, introTimeMin: 7, introMinWords: 40 }] }], answerKey: {} } as never, { source: 'claude' });
const wsBody1 = await createTest(d.db, { title: 'Workshop Q1 · Body 1', skill: 'writing', kind: 'practice', masteryStepId: 'ws-q1-body1',
  parts: [{ id: 'p1', title: 'Body 1', questionGroups: [{ id: 'w1', type: 'paragraph', prompt: `${q1Prompt}\n\nWrite Body 1 for your thesis.`, structure: 'PEEL', minWords: 90 }] }], answerKey: {} } as never, { source: 'claude' });
await createTest(d.db, { title: 'Workshop Q2 · Plan + introduction', skill: 'writing', kind: 'practice', masteryStepId: 'ws-q2-plan',
  parts: [{ id: 'p1', title: 'Task 2', questionGroups: [{ id: 'w1', type: 'writing_task2', prompt: 'Discuss both views and give your own opinion.', mode: 'plan_intro', planTimeMin: 3, introTimeMin: 7, introMinWords: 40 }] }], answerKey: {} } as never, { source: 'claude' });
const wsV1 = await finished(wsPlan.id, { w1: { plan: 'agree', introduction: 'Free transport is good for cities.' } }, 2, { summary: 'The thesis gives no reasons, and **free** is missing.', passed: false });
await recordMasteryAttempt(d.db, wsV1);
const wsV2 = await finished(wsPlan.id, { w1: { plan: 'partly agree · traffic ↓ · cost to taxpayers', introduction: 'It is sometimes argued that making buses and trains free of charge is the most effective way to ease urban congestion. I partly agree: free fares would persuade many drivers to leave their cars at home, but the cost to taxpayers means it cannot be the only measure.' } }, 1, { summary: 'Clear, partly-agree position with both reasons. 48 words, no copied phrases.', passed: true });
await recordMasteryAttempt(d.db, wsV2);

writeFileSync('.data/e2e/ids.json', JSON.stringify({ sample: SAMPLE, listening: listening.id, writing: writing.id, gallery: gallery.id, drill: drill.id, speaking: speaking.id, essay: essayTest.id, readingMarked, writingMarked, writing9: writing9.id, map: mapTest.id, w1Drill: w1Drill.id, wsBody1: wsBody1.id, wsV1, wsV2, dictation: dictation.id, abandoned: abandoned.id, abandonedAttempt }));
await d.close();
console.log('Ready. Start the server with:  PGLITE_DIR=.data/e2e/pglite UPLOAD_DIR=.data/e2e/uploads node server/dist/main.js');
