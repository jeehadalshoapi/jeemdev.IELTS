/*
 * Writing Workshop (Phase 18, owner's spec v1 §4). A chain is a mastery ladder whose steps have a kind (plan_intro,
 * body1, body2, conclusion, assembled, t1_overview, t1_comparison). Every attempt of a step's tests is a version; Claude's
 * feedback.passed decides it. Later steps show the latest passed earlier parts above the answer box, and the assembled
 * essay starts from them.
 */
import {
  countWords, ESSAY_PARTS, isWorkshopKind, WORKSHOP_STEP_LABELS,
  type TestContent, type WorkshopChain, type WorkshopContext, type WorkshopPart, type WorkshopStepView, type WorkshopVersion
} from '@ielts/shared';
import { asc, desc, inArray, isNotNull, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { attempts, lessons, masterySteps, tests } from '../db/schema';

type WritingGroup = { id: string; type: string; mode?: string };

/** the first writing group of a test: the one a workshop step is about */
export function writingGroupOf(content: TestContent): WritingGroup | null {
  for (const p of content.parts) for (const g of p.questionGroups as WritingGroup[]) {
    if (g.type === 'writing_task2' || g.type === 'paragraph' || g.type === 'writing_task1') return g;
  }
  return null;
}

/** the text written for a step (the introduction of a plan + introduction drill, with its plan) */
export function answerOf(content: TestContent, answers: Record<string, unknown>, state: Record<string, unknown>): { text: string; plan?: string } {
  const g = writingGroupOf(content);
  if (!g) return { text: '' };
  const v = answers[g.id];
  if (g.type === 'writing_task2' && g.mode === 'plan_intro') {
    const o = (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as { plan?: unknown; introduction?: unknown };
    return { text: typeof o.introduction === 'string' ? o.introduction : '', plan: typeof o.plan === 'string' ? o.plan : '' };
  }
  const plan = state[`plan:${g.id}`];
  return { text: typeof v === 'string' ? v : '', ...(typeof plan === 'string' && plan.trim() ? { plan } : {}) };
}

const latestPassed = (s: WorkshopStepView) => [...s.versions].reverse().find(v => v.passed === true) ?? null;
const partOf = (s: WorkshopStepView, v: WorkshopVersion): WorkshopPart => ({
  kind: s.kind!, label: s.label, text: v.text, ...(v.plan ? { plan: v.plan } : {}), version: v.version, attemptId: v.attemptId
});

/** every workshop chain (only ladders with step kinds; the old mastery ladders are left out), or one ladder */
export async function listWorkshop(db: Db, ladder?: string): Promise<WorkshopChain[]> {
  const kinded = await db.selectDistinct({ ladder: masterySteps.ladder }).from(masterySteps).where(isNotNull(masterySteps.kind));
  const ladders = kinded.map(r => r.ladder).filter(l => !ladder || l === ladder).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  if (!ladders.length) return [];
  const stepRows = await db.select().from(masterySteps).where(inArray(masterySteps.ladder, ladders)).orderBy(asc(masterySteps.order), asc(masterySteps.id));
  const stepIds = stepRows.map(s => s.id);
  const linked = sql<string>`${tests.content}->>'masteryStepId'`;
  const testRows = await db.select({ id: tests.id, status: tests.status, content: tests.content, createdAt: tests.createdAt, stepId: linked })
    .from(tests).where(inArray(linked, stepIds)).orderBy(desc(tests.createdAt));
  const testById = new Map(testRows.map(t => [t.id, t]));
  const attemptRows = testRows.length
    ? await db.select().from(attempts).where(inArray(attempts.testId, testRows.map(t => t.id))).orderBy(asc(attempts.startedAt))
    : [];
  const lessonIds = [...new Set(stepRows.map(s => s.lessonId).filter((x): x is string => !!x))];
  const lessonTitles = new Map(lessonIds.length ? (await db.select({ id: lessons.id, title: lessons.title }).from(lessons).where(inArray(lessons.id, lessonIds))).map(l => [l.id, l.title] as const) : []);

  const stepView = (s: typeof stepRows[number]): WorkshopStepView => {
    const mine = attemptRows.filter(a => testById.get(a.testId)?.stepId === s.id);
    const versions = mine.map((a, i): WorkshopVersion => {
      const t = testById.get(a.testId)!;
      const ans = answerOf(t.content, a.answers, a.state);
      const fb = a.status === 'marked' ? a.feedback : null;
      return {
        version: i + 1, attemptId: a.id, testId: a.testId, status: a.status,
        passed: typeof fb?.passed === 'boolean' ? fb.passed : null,
        startedAt: a.startedAt.toISOString(), submittedAt: a.submittedAt?.toISOString() ?? null, markedAt: fb?.savedAt ?? null,
        text: ans.text, ...(ans.plan ? { plan: ans.plan } : {}), words: countWords(ans.text).words,
        band: typeof fb?.overallBand === 'number' ? fb.overallBand : null, summary: fb?.summary ?? null
      };
    });
    const kind = isWorkshopKind(s.kind) ? s.kind : null;
    return {
      id: s.id, kind, label: kind ? WORKSHOP_STEP_LABELS[kind] : s.title, title: s.title, task: s.task, order: s.order, status: s.status, versions,
      openTestId: testRows.find(t => t.stepId === s.id && t.status === 'assigned')?.id ?? null,
      inProgressAttemptId: [...versions].reverse().find(v => v.status === 'in_progress')?.attemptId ?? null
    };
  };

  return ladders.map(code => {
    const rows = stepRows.filter(s => s.ladder === code);
    const steps = rows.map(stepView);
    const assembled = steps.find(s => s.kind === 'assembled');
    const assembledPass = assembled ? latestPassed(assembled) : null;
    const best = assembled && assembledPass ? [partOf(assembled, assembledPass)]
      : ESSAY_PARTS.flatMap(k => {
        const s = steps.find(x => x.kind === k);
        const v = s ? latestPassed(s) : null;
        return s && v ? [partOf(s, v)] : [];
      });
    let latestNote: WorkshopChain['latestNote'] = null;
    let latestNoteAt = '';
    for (const s of steps) for (const v of s.versions) {
      if (v.summary && v.markedAt && (!latestNote || v.markedAt > latestNoteAt)) {
        latestNote = { stepTitle: s.title, version: v.version, attemptId: v.attemptId, summary: v.summary, passed: v.passed };
        latestNoteAt = v.markedAt;
      }
    }
    const lessonId = rows.find(r => r.lessonId)?.lessonId ?? null;
    return {
      ladder: code, ladderTitle: rows.find(r => r.ladderTitle)?.ladderTitle ?? null,
      lessonId, lessonTitle: lessonId ? lessonTitles.get(lessonId) ?? null : null,
      lessonIds: [...new Set(rows.map(r => r.lessonId).filter((x): x is string => !!x))],
      steps, current: (steps.find(s => s.status === 'recheck') ?? steps.find(s => s.status === 'active'))?.id ?? null,
      best, latestNote
    };
  });
}

/** the earlier passed parts a step builds on: everything before it in the essay (null when the test is not a workshop step) */
export async function workshopContext(db: Db, content: TestContent): Promise<WorkshopContext | null> {
  const stepId = content.masteryStepId;
  if (!stepId) return null;
  const [step] = await db.select().from(masterySteps).where(inArray(masterySteps.id, [stepId])).limit(1);
  if (!step || !isWorkshopKind(step.kind)) return null;
  const [chain] = await listWorkshop(db, step.ladder);
  if (!chain) return null;
  const before = chain.steps.filter(s => s.order < step.order);
  // Task 1: a comparison paragraph builds on the overview of the same visual (the step just before it); an overview on nothing.
  // Task 2: every earlier part of the essay.
  const builtOn = step.kind === 't1_comparison' ? before.filter(s => s.kind === 't1_overview').slice(-1)
    : step.kind === 't1_overview' ? []
      : before.filter(s => s.kind && ESSAY_PARTS.includes(s.kind) && s.kind !== 't1_overview' && s.kind !== 't1_comparison');
  const parts = builtOn.flatMap(s => { const v = latestPassed(s); return v ? [partOf(s, v)] : []; });
  return { ladder: chain.ladder, ladderTitle: chain.ladderTitle, step: { id: step.id, kind: step.kind, title: step.title }, parts };
}

/** the assembled essay starts from the passed introduction, bodies and conclusion (null when there is nothing to fill) */
export async function assembledPrefill(db: Db, content: TestContent): Promise<{ groupId: string; text: string } | null> {
  const g = writingGroupOf(content);
  if (!g || g.type !== 'writing_task2' || g.mode === 'plan_intro') return null;
  const ctx = await workshopContext(db, content);
  if (!ctx || ctx.step.kind !== 'assembled') return null;
  const text = ctx.parts.filter(p => p.kind !== 't1_overview' && p.kind !== 't1_comparison').map(p => p.text.trim()).filter(Boolean).join('\n\n');
  return text ? { groupId: g.id, text } : null;
}
