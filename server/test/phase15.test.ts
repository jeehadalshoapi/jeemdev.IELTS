import type { LessonSummary, LessonView } from '@ielts/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listLessons, saveLesson, updateLesson } from '../src/study/store';
import { Client, startServer, type TestServer } from './helpers';

let srv: TestServer;
let me: Client;
beforeAll(async () => {
  srv = await startServer();
  me = new Client(srv.url);
  await me.login();
});
afterAll(async () => { await srv.close(); });

const summaries = async () => Object.fromEntries((await (await me.get('/api/lessons')).json() as LessonSummary[]).map(l => [l.id, l]));
const put = (id: string, body: unknown) => me.request('PUT', `/api/lessons/${id}/favorite`, body);

describe('lesson favourites (Phase 15)', () => {
  it('stars a lesson, keeps the star when Claude rewrites it, and does not count as an update', async () => {
    const db = srv.database.db;
    await saveLesson(db, { id: 'ref-reading', kind: 'reference', title: 'Reading', sections: [{ markdown: 'x' }] }, 'create');
    await saveLesson(db, { id: 'day3-tfng', day: 3, title: 'TFNG', sections: [{ markdown: 'x' }] }, 'create');
    expect((await summaries())['ref-reading']!.favorite).toBe(false);
    const before = (await summaries())['ref-reading']!.updatedAt;

    expect((await put('ref-reading', { favorite: true })).status).toBe(200);
    const after = (await summaries())['ref-reading']!;
    expect(after.favorite).toBe(true);
    expect(after.updatedAt).toBe(before); // no "Updated" pill just for a star
    expect((await (await me.get('/api/lessons/ref-reading')).json() as LessonView).favorite).toBe(true);

    await updateLesson(db, 'ref-reading', { summary: 'rewritten by Claude' });
    expect((await summaries())['ref-reading']!.favorite).toBe(true);

    // the connector can ask for the starred pages only
    expect((await listLessons(db, { favorite: true })).map(l => l.id)).toEqual(['ref-reading']);
    expect((await listLessons(db, { favorite: false })).map(l => l.id)).toEqual(['day3-tfng']);

    expect((await put('ref-reading', { favorite: false })).status).toBe(200);
    expect((await summaries())['ref-reading']!.favorite).toBe(false);
  });

  it('refuses unknown lessons, bad bodies and visitors without a login', async () => {
    expect((await put('no-such-lesson', { favorite: true })).status).toBe(404);
    expect((await put('day3-tfng', { favorite: 'yes' })).status).toBe(400);
    expect((await put('day3-tfng', {})).status).toBe(400);
    const anon = new Client(srv.url);
    await anon.get('/login');
    expect((await anon.request('PUT', '/api/lessons/day3-tfng/favorite', { favorite: true })).status).toBe(401);
  });
});
