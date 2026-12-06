import type { LessonSummary } from '@ielts/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setPlan } from '../src/study/plan';
import { listLessons, saveLesson } from '../src/study/store';
import { Client, startServer, type TestServer } from './helpers';

let srv: TestServer;
let me: Client;
beforeAll(async () => {
  srv = await startServer();
  me = new Client(srv.url);
  await me.login();
});
afterAll(async () => { await srv.close(); });

const lesson = (id: string, extra: Record<string, unknown>) => ({ id, title: id, sections: [{ markdown: 'text' }], ...extra });

describe('Lessons page data (Phase 14)', () => {
  it('a lesson carries the study date of its plan day and the day it was added', async () => {
    const db = srv.database.db;
    await setPlan(db, { days: [{ day: 3, date: '2026-10-20', title: 'Reading', blocks: [{ id: 'd3b1', title: 'Lesson 3' }] }] });
    await saveLesson(db, lesson('day3-tfng', { day: 3, week: 'foundation', skill: 'reading' }), 'create');
    await saveLesson(db, lesson('day9-speaking', { day: 9, skill: 'speaking' }), 'create'); // no plan day 9
    await saveLesson(db, lesson('ref-reading', { kind: 'reference', skill: 'reading' }), 'create');

    const r = await me.get('/api/lessons');
    expect(r.status).toBe(200);
    const byId = Object.fromEntries((await r.json() as LessonSummary[]).map(l => [l.id, l]));
    expect(byId['day3-tfng']!.date).toBe('2026-10-20');
    expect(byId['day9-speaking']!.date).toBeNull();
    expect(byId['ref-reading']!.date).toBeNull();
    for (const l of Object.values(byId)) expect(Number.isNaN(Date.parse(l.createdAt))).toBe(false);

    // the connector's list_lessons uses the same summaries
    expect((await listLessons(db, { skill: 'reading', kind: 'lesson' })).map(l => [l.id, l.date])).toEqual([['day3-tfng', '2026-10-20']]);
  });
});
