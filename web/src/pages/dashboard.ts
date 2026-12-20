/*
 * #/ — the dashboard (Phase 17, spec v1 §5). The first screen holds only: the countdown to the exam (+ pinned pages
 * such as "Start here"), Today (today's plan blocks), the next Writing Workshop step (Phase 18), and the current level
 * per skill with the target.
 * Everything else folds into one line each below: tests in progress, new feedback, tests to do.
 * Finished tests and every result live on the Done page (#/done); charts on History.
 */
import { EXAM_SKILLS, type AttemptSummary, type DashboardResponse, type ExamInfo, type ExamSkill, type LessonSummary, type TestListItem } from '@ielts/shared';
import { api } from '../lib/api';
import { el } from '../lib/dom';
import { calendarDaysUntil, daysUntil, fmtDate, fmtDay } from '../lib/format';
import { confirmDialog, toast } from '../lib/ui';
import { appHeader, fmtBandValue, kindBadge, skillBadge, timeText } from './common';
import { todayCard } from './plan';
import { loadWorkshop, nextStepCard } from './workshop';

const SKILL_NAME: Record<ExamSkill, string> = { listening: 'Listening', reading: 'Reading', writing: 'Writing', speaking: 'Speaking' };

export async function mountDashboard(root: HTMLElement): Promise<void> {
  const [d, exam, lessons, today, chains] = await Promise.all([
    api<DashboardResponse>('/dashboard'), api<ExamInfo>('/exam'), api<LessonSummary[]>('/lessons'), todayCard(), loadWorkshop()]);
  const page = el('div', { class: 'page dash' });
  root.append(appHeader('Dashboard'), page);

  const pinned = lessons.filter(l => l.pinned && !l.archived && l.section !== 'hidden');
  page.append(countdownCard(exam, pinned));
  if (today) page.appendChild(today);
  const next = nextStepCard(chains);
  if (next) page.appendChild(next);
  page.appendChild(levelCard(exam));

  // below the first screen: one folded line each
  const toDo = d.assigned.filter(t => !t.inProgressAttemptId);
  const fold = (cls: string, title: string, count: number, body: () => HTMLElement, open = false) => count
    ? el('details', { class: `dash-fold ${cls}`, ...(open ? { open: true } : {}) }, el('summary', null, `${title} (${count})`), body()) : null;
  page.append(...[
    fold('fold-progress', 'Continue where you left off', d.inProgress.length, () => {
      const grid = el('div', { class: 'card-grid' });
      // after a discard the whole page is drawn again: the test goes back to "To do"
      grid.append(...d.inProgress.map(a => inProgressCard(a, async () => {
        if (await discardAttempt(a)) { root.replaceChildren(); await mountDashboard(root); }
      })));
      return grid;
    }),
    fold('fold-feedback', 'New feedback from Claude', d.newFeedback.length, () => el('ul', { class: 'plain-list fb-new' }, d.newFeedback.map(a => el('li', null,
      el('a', { href: `#/result/${a.id}` }, el('b', null, a.title)), ' ', skillBadge(a.skill),
      ` · band ${fmtBandValue(a.feedbackBand ?? a.autoScore?.band)} · ${fmtDate(a.submittedAt)}`)))),
    fold('fold-todo', 'Tests to do', toDo.length, () => el('div', { class: 'card-grid' }, toDo.map(testCard)))
  ].filter((x): x is HTMLDetailsElement => !!x));
  page.appendChild(el('p', { class: 'dash-links muted' },
    el('a', { href: '#/done' }, `✓ Done (${d.doneCount})`), ' · ', el('a', { href: '#/history' }, '📈 Progress charts'), ' · ', el('a', { href: '#/import' }, '＋ Import a test')));
}

/** "IELTS Academic · Sat 23 Jan 2027 · 34 days left", and the pinned pages (e.g. 📌 Start here) */
function countdownCard(exam: ExamInfo, pinned: LessonSummary[]): HTMLElement {
  const name = exam.name ?? 'IELTS';
  let main: HTMLElement;
  if (exam.testDate) {
    const n = calendarDaysUntil(exam.testDate);
    const left = n > 1 ? `${n} days left` : n === 1 ? 'tomorrow' : n === 0 ? 'today' : 'done';
    main = el('div', { class: 'countdown-main' },
      el('span', { class: 'countdown-days' }, n > 1 ? String(n) : n === 1 ? '1' : n === 0 ? '0' : '✓'),
      el('div', null, el('b', null, `${name} · ${fmtDay(exam.testDate)} ${exam.testDate.slice(0, 4)}`), el('div', { class: 'muted' }, n > 1 ? left : `The test is ${left}.`)));
  } else {
    main = el('div', { class: 'countdown-main' }, el('div', null, el('b', null, name), el('div', { class: 'muted' }, 'No test date yet: ask Claude to set it (set_exam).')));
  }
  return el('section', { class: 'card countdown-card' }, main,
    pinned.length ? el('div', { class: 'pinned-links' }, pinned.map(l => el('a', { class: 'btn btn-sm', href: `#/lesson/${encodeURIComponent(l.id)}` }, `📌 ${l.title}`))) : null);
}

/** four small numbers (the latest real result per skill, with its date) and the target line */
function levelCard(exam: ExamInfo): HTMLElement {
  const t = exam.targets;
  const target = [t.overall !== undefined ? `${fmtBandValue(t.overall)} overall` : null,
    ...EXAM_SKILLS.filter(s => t[s] !== undefined).map(s => `${SKILL_NAME[s]} ${fmtBandValue(t[s])}`)].filter(Boolean).join(', ');
  return el('section', { class: 'card level-card' },
    el('div', { class: 'card-head' }, el('h3', { class: 'card-title' }, 'Current level')),
    el('div', { class: 'level-grid' }, EXAM_SKILLS.map(s => {
      const lv = exam.level[s];
      return el('div', { class: 'level-cell', dataset: { skill: s } },
        el('div', { class: 'stat-label' }, SKILL_NAME[s]),
        el('div', { class: 'level-band' }, lv ? fmtBandValue(lv.band) : '–'),
        el('div', { class: 'stat-sub', title: lv?.source ?? '' }, lv ? new Date(`${lv.date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'no result'));
    })),
    el('p', { class: 'level-target muted' }, target ? `Target: ${target}` : 'No target yet: ask Claude to set it (set_exam).'));
}

/** asks first, then deletes an attempt that is still in progress; true when it was deleted */
export async function discardAttempt(a: Pick<AttemptSummary, 'id' | 'title' | 'answered'>): Promise<boolean> {
  const ok = await confirmDialog(
    el('div', null, el('p', null, `Discard your attempt at "${a.title}"?`),
      el('p', { class: 'muted' }, `${a.answered ? `Your ${a.answered} answer${a.answered === 1 ? '' : 's'}, notes and recordings` : 'Its notes and recordings'} will be deleted. The test itself stays, so you can start it again later.`)),
    { title: 'Discard attempt', ok: 'Discard', danger: true });
  if (!ok) return false;
  try {
    await api(`/attempts/${a.id}`, { method: 'DELETE' });
    toast('Attempt discarded', 'ok');
    return true;
  } catch (e) {
    toast((e as Error).message, 'err');
    return false;
  }
}



export function dueBadge(due: string | null): HTMLElement | null {
  if (!due) return null;
  const n = daysUntil(due);
  const cls = n < 0 ? 'pill-bad' : n <= 1 ? 'pill-warn' : 'pill-ok';
  const text = n < 0 ? `Overdue (${fmtDay(due)})` : n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : `Due ${fmtDay(due)}`;
  return el('span', { class: cls }, text);
}

/** "W1 Introduction ●○" for a test of a mastery step */
export function masteryPill(m: NonNullable<TestListItem['mastery']>): HTMLElement {
  const dots = '●'.repeat(Math.min(m.passesInARow, m.inARow)) + '○'.repeat(Math.max(0, m.inARow - m.passesInARow));
  return el('a', { class: `badge badge-mastery st-${m.status}`, href: '#/workshop', title: `Workshop step: ${m.passesInARow} of ${m.inARow} passes in a row` },
    `🎯 ${m.title} ${m.status === 'passed' ? '✓' : dots}`);
}

export function testCard(t: TestListItem): HTMLElement {
  const meta = [
    t.marks ? `${t.marks} question${t.marks === 1 ? '' : 's'}` : `${t.parts} task${t.parts === 1 ? '' : 's'}`,
    t.timeLimitMin ? `⏱ ${t.timeLimitMin} min` : 'no time limit'
  ].join(' · ');
  const last = t.lastAttempt;
  return el('article', { class: `test-card mod-${t.skill}`, dataset: { testId: t.id } },
    el('div', { class: 'test-card-top' }, el('div', { class: 'badges' }, skillBadge(t.skill), kindBadge(t.kind)), dueBadge(t.dueDate)),
    el('h3', null, t.title),
    t.mastery ? el('div', null, masteryPill(t.mastery)) : null,
    el('div', { class: 'test-meta' }, meta),
    el('div', { class: 'test-last' },
      last ? el('a', { href: `#/result/${last.id}` }, `Last: ${fmtDate(last.submittedAt)}${last.autoScore?.total ? ` · ${last.autoScore.raw}/${last.autoScore.total}` : ''}${(last.feedbackBand ?? last.autoScore?.band) != null ? ` · band ${fmtBandValue(last.feedbackBand ?? last.autoScore?.band)}` : ''}`)
        : t.attemptCount ? `${t.attemptCount} attempt${t.attemptCount === 1 ? '' : 's'}` : 'Not started',
      t.inProgressAttemptId ? el('span', { class: 'pill-warn' }, 'In progress') : null),
    el('div', { class: 'test-actions' },
      t.inProgressAttemptId
        ? el('a', { class: 'btn btn-primary', href: `#/attempt/${t.inProgressAttemptId}` }, '▶ Resume')
        : el('a', { class: 'btn btn-primary', href: `#/test/${t.id}` }, last ? '↻ Try again' : '▶ Start'),
      el('a', { class: 'btn', href: `#/test/${t.id}` }, 'Details')));
}

function inProgressCard(a: AttemptSummary, onDiscard: () => void): HTMLElement {
  return el('article', { class: `test-card mod-${a.skill}`, dataset: { attemptId: a.id } },
    el('div', { class: 'test-card-top' }, el('div', { class: 'badges' }, skillBadge(a.skill), el('span', { class: 'badge' }, a.mode === 'exam' ? 'Exam mode' : 'Practice mode'))),
    el('h3', null, a.title),
    el('div', { class: 'progress' }, el('div', { class: 'progress-fill', style: { width: `${a.items ? (a.answered / a.items) * 100 : 0}%` } })),
    el('div', { class: 'test-meta' }, `${a.answered} of ${a.items} answered · ${timeText(a)}`),
    el('div', { class: 'test-last' }, `Started ${fmtDate(a.startedAt)}`),
    el('div', { class: 'test-actions' },
      el('a', { class: 'btn btn-primary', href: `#/attempt/${a.id}` }, '▶ Resume'),
      el('button', { class: 'btn btn-discard', type: 'button', title: 'Delete this attempt', onclick: onDiscard }, '🗑 Discard')));
}
