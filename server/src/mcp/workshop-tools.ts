/* Connector tool for the Writing Workshop (Phase 18, owner's spec v1 §4, §6 get_workshop). */
import { describePassRule } from '@ielts/shared';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { Db } from '../db/client';
import { listMastery } from '../study/mastery';
import { listWorkshop } from '../study/workshop';
import { fail, logged, ok } from './common';

const HOW = 'A workshop question is a mastery ladder (e.g. ladder "ws-q1") whose steps have a kind, in order: plan_intro (writing_task2 with mode "plan_intro") → body1 → body2 → conclusion (paragraph tests) → assembled (a writing_task2 essay; the site fills it with the passed parts). Task 1 track: t1_overview, t1_comparison. Make the steps with upsert_mastery_step { kind, passRule: { claude: true }, lessonId: the question page (a lesson in section "workshop") }, link one test per step with create_test { masteryStepId }, and mark each attempt with save_feedback { passed: true / false } against the pass rule. A step that does not pass is retried on the SAME test: every attempt is a version (v1, v2…). Later steps show the latest passed earlier parts above the answer box.';

export function registerWorkshopTools(server: McpServer, db: Db, origin: string): void {
  const Args = z.object({ chain: z.string().min(1).max(20).optional().describe('one chain (its ladder code, e.g. "ws-q1"); leave out for a summary of every chain') });
  server.registerTool('get_workshop', {
    title: 'Get the Writing Workshop',
    description: `The Writing Workshop. Without "chain": every chain with its current step and how many versions each step has. With "chain": the question page, every step (kind, status, pass rule) with every version (attempt id, status, passed, the text written, words, band, Claude's summary, links), the current step, and the best version so far (the passed parts joined). ${HOW}`,
    inputSchema: Args,
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, logged('get_workshop', async (a: z.infer<typeof Args>) => {
    const chains = await listWorkshop(db, a.chain);
    if (a.chain && !chains.length) return fail(`There is no workshop chain "${a.chain}". A chain is a ladder whose steps have a kind (upsert_mastery_step). Chains: ${(await listWorkshop(db)).map(c => c.ladder).join(', ') || 'none yet'}.`);
    const lessonUrl = (id: string | null) => (id ? `${origin}/#/lesson/${encodeURIComponent(id)}` : null);
    if (!a.chain) {
      return ok({
        chains: chains.map(c => ({
          chain: c.ladder, title: c.ladderTitle, questionPage: lessonUrl(c.lessonId), current: c.current,
          steps: c.steps.map(s => ({ id: s.id, kind: s.kind, status: s.status, versions: s.versions.length, passed: s.versions.some(v => v.passed === true) }))
        })),
        url: `${origin}/#/workshop`
      });
    }
    const c = chains[0]!;
    const rules = new Map((await listMastery(db, c.ladder)).ladders.flatMap(l => l.steps).map(s => [s.id, describePassRule(s.passRule)]));
    return ok({
      chain: c.ladder, title: c.ladderTitle, questionPage: lessonUrl(c.lessonId), current: c.current,
      steps: c.steps.map(s => ({
        id: s.id, kind: s.kind, title: s.title, task: s.task, status: s.status, passRule: rules.get(s.id) ?? null,
        openTest: s.openTestId ? `${origin}/#/test/${s.openTestId}` : null, openTestId: s.openTestId,
        versions: s.versions.map(v => ({ ...v, resultsUrl: v.status === 'in_progress' ? null : `${origin}/#/result/${v.attemptId}` }))
      })),
      best: c.best.map(p => ({ kind: p.kind, version: p.version, text: p.text })),
      latestNote: c.latestNote
    });
  }));
}
