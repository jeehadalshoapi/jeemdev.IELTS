import type { LessonFolder, LessonSummary, LessonView } from '@ielts/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fileLessons } from '../src/study/folders';
import { listLessons, saveLesson } from '../src/study/store';
import { Client, startServer, type TestServer } from './helpers';

let srv: TestServer;
let me: Client;
beforeAll(async () => {
  srv = await startServer();
  me = new Client(srv.url);
  await me.login();
  for (const id of ['day3-tfng', 'day17-ynng', 'ref-reading']) {
    await saveLesson(srv.database.db, { id, title: id, ...(id.startsWith('ref') ? { kind: 'reference' } : {}), sections: [{ markdown: 'x' }] }, 'create');
  }
});
afterAll(async () => { await srv.close(); });

const json = async <T>(r: Response) => (await r.json()) as T;
const folders = async () => json<LessonFolder[]>(await me.get('/api/lesson-folders'));
const lessonsById = async () => Object.fromEntries((await json<LessonSummary[]>(await me.get('/api/lessons'))).map(l => [l.id, l]));

describe('lesson folders (Phase 16)', () => {
  let traps: LessonFolder;
  let exam: LessonFolder;

  it('creates folders with different colours and refuses a second one with the same name', async () => {
    const a = await me.post('/api/lesson-folders', { name: '  Reading traps ' });
    expect(a.status).toBe(201);
    traps = await json<LessonFolder>(a);
    expect(traps).toMatchObject({ name: 'Reading traps', color: 'blue', count: 0 });
    exam = await json<LessonFolder>(await me.post('/api/lesson-folders', { name: 'Exam week', color: 'red' }));
    expect(exam.color).toBe('red');
    expect((await json<LessonFolder>(await me.post('/api/lesson-folders', { name: 'Third' }))).color).toBe('green'); // first unused
    const dup = await me.post('/api/lesson-folders', { name: 'reading TRAPS' });
    expect(dup.status).toBe(409);
    expect((await json<{ message: string }>(dup)).message).toContain('"Reading traps"');
    expect((await me.post('/api/lesson-folders', { name: '' })).status).toBe(400);
    expect((await me.post('/api/lesson-folders', { name: 'x', color: 'gold' })).status).toBe(400);
  });

  it('puts a page in several folders and lists it', async () => {
    expect((await me.request('PUT', '/api/lessons/ref-reading/folders', { folderIds: [traps.id, exam.id] })).status).toBe(200);
    expect((await me.request('PUT', '/api/lessons/day17-ynng/folders', { folderIds: [traps.id] })).status).toBe(200);
    const l = await lessonsById();
    expect(l['ref-reading']!.folders.sort()).toEqual([traps.id, exam.id].sort());
    expect(l['day3-tfng']!.folders).toEqual([]);
    expect((await json<LessonView>(await me.get('/api/lessons/ref-reading'))).folders).toHaveLength(2);
    expect((await folders()).map(f => [f.name, f.count])).toEqual([['Reading traps', 2], ['Exam week', 1], ['Third', 0]]);
    // taking it out of one folder
    await me.request('PUT', '/api/lessons/ref-reading/folders', { folderIds: [exam.id] });
    expect((await lessonsById())['ref-reading']!.folders).toEqual([exam.id]);
    // unknown lesson / folder
    expect((await me.request('PUT', '/api/lessons/nope/folders', { folderIds: [] })).status).toBe(404);
    expect((await me.request('PUT', '/api/lessons/day3-tfng/folders', { folderIds: ['00000000-0000-4000-8000-000000000000'] })).status).toBe(400);
  });

  it('renames, recolours and deletes a folder; the lessons stay', async () => {
    expect((await me.patch(`/api/lesson-folders/${exam.id}`, { name: 'Last week', color: 'purple' })).status).toBe(200);
    expect((await me.patch(`/api/lesson-folders/${exam.id}`, { name: 'reading traps' })).status).toBe(409);
    expect((await folders()).find(f => f.id === exam.id)).toMatchObject({ name: 'Last week', color: 'purple' });
    expect((await me.request('DELETE', `/api/lesson-folders/${exam.id}`)).status).toBe(200);
    expect((await me.request('DELETE', `/api/lesson-folders/${exam.id}`)).status).toBe(404);
    const l = await lessonsById();
    expect(l['ref-reading']).toBeTruthy();
    expect(l['ref-reading']!.folders).toEqual([]);
  });

  it('the connector files lessons by folder name, creating the folder when needed', async () => {
    const db = srv.database.db;
    const r = await fileLessons(db, { folder: 'reading TRAPS', lessonIds: ['day3-tfng', 'day17-ynng', 'ghost'] });
    expect(r.created).toBe(false);
    expect(r.changed).toEqual(['day3-tfng']); // day17 was already in it
    expect(r.unknownLessons).toEqual(['ghost']);
    expect(r.folder.count).toBe(2);
    const made = await fileLessons(db, { folder: 'Writing method', lessonIds: ['ref-reading'], color: 'teal' });
    expect(made).toMatchObject({ created: true, changed: ['ref-reading'] });
    expect(made.folder.color).toBe('teal');
    expect((await listLessons(db, { folderId: made.folder.id })).map(l => l.id)).toEqual(['ref-reading']);
    const out = await fileLessons(db, { folder: 'Writing method', lessonIds: ['ref-reading'], remove: true });
    expect(out.changed).toEqual(['ref-reading']);
    await expect(fileLessons(db, { folder: 'No such', lessonIds: ['ref-reading'], remove: true })).rejects.toThrow('no folder called');
  });

  it('needs a login', async () => {
    const anon = new Client(srv.url);
    await anon.get('/login');
    expect((await anon.get('/api/lesson-folders')).status).toBe(401);
    expect((await anon.post('/api/lesson-folders', { name: 'x' })).status).toBe(401);
  });
});
