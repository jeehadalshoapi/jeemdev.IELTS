/*
 * Writing Workshop (Phase 18, owner's spec v1 §4). #/workshop lists the questions (chains) with their steps; each question's
 * lesson page (section "workshop") gets the "My work" panel of §4.4: every step with every version (v1 ✗ v2 ✓ …),
 * open / continue, Claude's latest note, and the best version so far. The dashboard shows the next step (one line).
 * Replaces the Phase 12 Mastery page: the old ladders (no step kinds) are no longer shown.
 */
import { nextWorkshopStep, type WorkshopChain, type WorkshopResponse, type WorkshopStepView, type WorkshopVersion } from '@ielts/shared';
import { api } from '../lib/api';
import { el } from '../lib/dom';
import { mdRich } from '../lib/markup';
import { appHeader } from './common';

const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export async function loadWorkshop(): Promise<WorkshopChain[]> {
  try { return (await api<WorkshopResponse>('/workshop')).chains; } catch { return []; }
}

/** v1 ✗ · v2 ✓ (passed 21 Dec) · v3 … — each version opens its result (or the attempt while it is in progress) */
function versionChip(v: WorkshopVersion): HTMLElement {
  const [mark, cls, what] = v.status === 'in_progress' ? ['…', 'v-open', 'in progress']
    : v.status === 'submitted' ? ['⏳', 'v-wait', 'waiting for Claude']
      : v.passed === true ? ['✓', 'v-pass', `passed ${v.markedAt ? day(v.markedAt) : ''}`.trim()]
        : v.passed === false ? ['✗', 'v-fail', 'not passed yet'] : ['•', 'v-wait', 'marked'];
  return el('a', {
    class: `v-chip ${cls}`, href: v.status === 'in_progress' ? `#/attempt/${v.attemptId}` : `#/result/${v.attemptId}`,
    title: `Version ${v.version}: ${what}${v.words ? ` · ${v.words} words` : ''}${v.band !== null ? ` · band ${v.band}` : ''}`
  }, `v${v.version} ${mark}`, v.passed === true && v.markedAt ? el('span', { class: 'v-date' }, ` (passed ${day(v.markedAt)})`) : null);
}

function stepAction(chain: WorkshopChain, s: WorkshopStepView): HTMLElement | null {
  const isCurrent = chain.current === s.id;
  if (isCurrent && s.inProgressAttemptId) return el('a', { class: 'btn btn-sm btn-primary', href: `#/attempt/${s.inProgressAttemptId}` }, 'Continue');
  if (isCurrent && s.openTestId) return el('a', { class: 'btn btn-sm btn-primary', href: `#/test/${s.openTestId}` }, s.versions.length ? `Write v${s.versions.length + 1}` : 'Start');
  if (isCurrent) return el('span', { class: 'muted ws-wait' }, 'Claude adds the task');
  const passed = [...s.versions].reverse().find(v => v.passed === true);
  return passed ? el('a', { class: 'btn btn-sm', href: `#/result/${passed.attemptId}` }, 'Open') : null;
}

/** "Body 1 (v2)" for the status line */
function statusText(chain: WorkshopChain): string {
  const s = chain.steps.find(x => x.id === chain.current);
  if (!s) return chain.steps.length && chain.steps.every(x => x.status === 'passed') ? 'All steps passed ✓' : 'Not started';
  const v = s.inProgressAttemptId ? s.versions.find(x => x.attemptId === s.inProgressAttemptId)?.version ?? s.versions.length : s.versions.length + 1;
  return `${s.label} (v${v})`;
}

/** the passed parts joined: the essay as it stands */
function bestBlock(chain: WorkshopChain): HTMLElement {
  return el('section', { class: 'ws-best' },
    el('h4', null, 'Best version so far'),
    chain.best.length
      ? chain.best.map(p => el('div', { class: 'ws-best-part', dataset: { kind: p.kind } },
        el('div', { class: 'ws-part-label' }, `${p.label} · v${p.version}`),
        el('div', { class: 'ws-text' }, p.text)))
      : el('p', { class: 'muted' }, 'Nothing passed yet. Each part you pass appears here, in essay order.'));
}

/** §4.4 "My work" on the question page */
export function workPanel(chain: WorkshopChain): HTMLElement {
  const note = chain.latestNote;
  return el('section', { class: 'card ws-panel', dataset: { chain: chain.ladder } },
    el('div', { class: 'card-head' }, el('h3', { class: 'card-title' }, 'My work'), el('span', { class: 'badge ws-status' }, `Status: ${statusText(chain)}`)),
    el('table', { class: 'ws-steps' }, el('tbody', null, chain.steps.map(s => el('tr', { class: `ws-step st-${s.status}${chain.current === s.id ? ' is-current' : ''}`, dataset: { step: s.id } },
      el('th', { scope: 'row' }, s.label, s.task ? el('div', { class: 'muted ws-task' }, s.task) : null),
      el('td', { class: 'ws-versions' }, s.versions.length ? s.versions.map(versionChip) : el('span', { class: 'muted' }, s.status === 'locked' ? '—' : 'no version yet')),
      el('td', { class: 'ws-action' }, stepAction(chain, s)))))),
    note ? el('div', { class: 'ws-note' },
      el('div', { class: 'ws-note-head' }, el('b', null, `Claude's notes · ${note.stepTitle} v${note.version}`), note.passed === true ? el('span', { class: 'pill-ok' }, 'Passed') : note.passed === false ? el('span', { class: 'pill-warn' }, 'Not passed yet') : null),
      el('div', { class: 'ws-note-text', html: mdRich(note.summary) }),
      el('a', { href: `#/result/${note.attemptId}` }, 'Full feedback →')) : null,
    bestBlock(chain));
}

/** the dashboard line: "Next workshop step: Q1 Opinion · Body 1 (v2)" */
export function nextStepCard(chains: WorkshopChain[]): HTMLElement | null {
  if (!chains.length) return null;
  const n = nextWorkshopStep(chains);
  return el('section', { class: 'card next-ws' },
    el('div', { class: 'next-ws-row' },
      el('span', { class: 'next-ws-label', title: 'Next workshop step' }, '✍️', el('span', { class: 'next-ws-word' }, ' Next workshop step')),
      n ? el('b', null, `${n.chain.ladderTitle ?? n.chain.ladder} · ${n.step.label} (v${n.version})`) : el('span', { class: 'muted' }, 'Every step is passed.'),
      n ? el('a', { class: 'btn btn-sm btn-primary', href: n.href }, n.step.inProgressAttemptId ? 'Continue' : 'Open') : null,
      el('a', { class: 'btn btn-ghost btn-sm next-ws-all', href: '#/workshop' }, 'All questions →')));
}

export async function mountWorkshop(root: HTMLElement): Promise<void> {
  const chains = await loadWorkshop();
  const page = el('div', { class: 'page workshop-page' });
  root.append(appHeader('Writing Workshop'), page);
  if (!chains.length) {
    page.appendChild(el('div', { class: 'empty' }, el('h3', null, 'No workshop questions yet'),
      el('p', null, 'Ask Claude in claude.ai to set up the Writing Workshop: one question per Task 2 type, practised part by part.')));
    return;
  }
  const next = nextStepCard(chains);
  if (next) page.appendChild(next);
  page.appendChild(el('div', { class: 'ws-grid' }, chains.map(c => el('article', { class: 'card ws-card', dataset: { chain: c.ladder } },
    el('div', { class: 'card-head' },
      el('h3', { class: 'card-title' }, c.lessonId ? el('a', { href: `#/lesson/${encodeURIComponent(c.lessonId)}` }, c.ladderTitle ?? c.ladder) : (c.ladderTitle ?? c.ladder)),
      el('span', { class: 'badge' }, statusText(c))),
    el('ol', { class: 'ws-strip' }, c.steps.map(s => {
      const last = s.versions[s.versions.length - 1];
      const mark = s.status === 'passed' ? '✓' : c.current === s.id ? '▶' : '·';
      return el('li', { class: `st-${s.status}${c.current === s.id ? ' is-current' : ''}`, title: `${s.label}: ${s.status}${s.versions.length ? ` · ${s.versions.length} version(s)` : ''}` },
        el('span', { class: 'ws-mark' }, mark), ` ${s.label}`, last ? el('span', { class: 'muted' }, ` · v${last.version}`) : null);
    })),
    el('div', { class: 'row-actions' },
      c.lessonId ? el('a', { class: 'btn btn-sm', href: `#/lesson/${encodeURIComponent(c.lessonId)}` }, 'Question page') : null,
      (() => { const s = c.steps.find(x => x.id === c.current); return s ? stepAction(c, s) : null; })())))));
}
