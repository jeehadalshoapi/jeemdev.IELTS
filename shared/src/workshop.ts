/*
 * Writing Workshop (Phase 18, owner's spec v1 §4). A workshop question is a mastery ladder whose steps have a `kind`:
 * plan + introduction → Body 1 → Body 2 → conclusion → assembled essay (Task 2), or Task 1 overview / comparison.
 * Each step repeats until Claude marks it passed (passRule { claude: true }); every attempt of a step's test is a version.
 */
import type { MasteryStatus } from './mastery';

export const WORKSHOP_STEPS = ['plan_intro', 'body1', 'body2', 'conclusion', 'assembled', 't1_overview', 't1_comparison'] as const;
export type WorkshopStepKind = (typeof WORKSHOP_STEPS)[number];
export const WORKSHOP_STEP_LABELS: Record<WorkshopStepKind, string> = {
  plan_intro: 'Plan + introduction', body1: 'Body 1', body2: 'Body 2', conclusion: 'Conclusion', assembled: 'Assembled essay',
  t1_overview: 'Task 1 introduction + overview', t1_comparison: 'Task 1 comparison paragraph'
};
/** the parts of the essay, in essay order (the plan goes with the introduction) */
export const ESSAY_PARTS: readonly WorkshopStepKind[] = ['plan_intro', 'body1', 'body2', 'conclusion', 't1_overview', 't1_comparison'];
export const isWorkshopKind = (k: unknown): k is WorkshopStepKind => typeof k === 'string' && (WORKSHOP_STEPS as readonly string[]).includes(k);

/** a passed part of the essay, shown above the answer box of a later step (read only) */
export interface WorkshopPart {
  kind: WorkshopStepKind;
  label: string;
  text: string;
  /** plan + introduction: the plan */
  plan?: string;
  version: number;
  attemptId: string;
}

/** GET /api/attempts/:id → workshop: what the step builds on */
export interface WorkshopContext {
  ladder: string;
  ladderTitle: string | null;
  step: { id: string; kind: WorkshopStepKind; title: string };
  parts: WorkshopPart[];
}

/** one attempt of a step's test = one version */
export interface WorkshopVersion {
  version: number;
  attemptId: string;
  testId: string;
  status: 'in_progress' | 'submitted' | 'marked';
  /** Claude's verdict (feedback.passed); null while not marked or not given */
  passed: boolean | null;
  startedAt: string;
  submittedAt: string | null;
  markedAt: string | null;
  /** the written part (the introduction for plan + introduction) */
  text: string;
  plan?: string;
  words: number;
  band: number | null;
  /** Claude's summary (markdown) */
  summary: string | null;
}

export interface WorkshopStepView {
  id: string;
  kind: WorkshopStepKind | null;
  label: string;
  title: string;
  task: string | null;
  order: number;
  status: MasteryStatus;
  versions: WorkshopVersion[];
  /** the test to open for the next version (the newest assigned test of the step) */
  openTestId: string | null;
  inProgressAttemptId: string | null;
}

export interface WorkshopChain {
  ladder: string;
  ladderTitle: string | null;
  /** the question page (a lesson in section "workshop") */
  lessonId: string | null;
  lessonTitle: string | null;
  /** every question page the steps link to (the Task 1 track has two) */
  lessonIds: string[];
  steps: WorkshopStepView[];
  /** the step to work on now (active / recheck), null when every step is passed */
  current: string | null;
  /** the passed parts joined: the assembled essay when it passed, else the latest passed version of each part */
  best: WorkshopPart[];
  /** Claude's latest marking in this chain */
  latestNote: { stepTitle: string; version: number; attemptId: string; summary: string; passed: boolean | null } | null;
}

export interface WorkshopResponse { chains: WorkshopChain[] }

/** "Q1 Opinion · write Body 1 (v2)" and where to go for it; null when nothing is open */
export function nextWorkshopStep(chains: readonly WorkshopChain[]): { chain: WorkshopChain; step: WorkshopStepView; version: number; href: string } | null {
  for (const chain of chains) {
    const step = chain.steps.find(s => s.id === chain.current);
    if (!step) continue;
    const version = step.inProgressAttemptId ? step.versions.find(v => v.attemptId === step.inProgressAttemptId)?.version ?? step.versions.length : step.versions.length + 1;
    const href = step.inProgressAttemptId ? `#/attempt/${step.inProgressAttemptId}`
      : step.openTestId ? `#/test/${step.openTestId}` : chain.lessonId ? `#/lesson/${encodeURIComponent(chain.lessonId)}` : '#/workshop';
    return { chain, step, version, href };
  }
  return null;
}
