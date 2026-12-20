/* Website API for lessons, the vocabulary bank and the mistakes log (Phase 8). Mounted behind the login. */
import { BlockPatch, LessonArchiveBody, LessonFavoriteBody, LessonFoldersBody, MISTAKE_CATEGORIES, MistakePatch, MistakeReviewBody, TodayQuery, WordPatch, type MistakeCategory } from '@ielts/shared';
import { getPlan, today, updateBlock } from './plan';
import type { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../db/client';
import { notFound } from '../http/errors';
import { createFolder, deleteFolder, listFolders, setLessonFolders, updateFolder } from './folders';
import { listMastery } from './mastery';
import { listWorkshop } from './workshop';
import { isUuid } from '../attempts/service';
import { makeQuiz } from './vocab-quiz';
import { getLesson, getVocabSet, listLessons, setLessonArchived, setLessonFavorite, listMistakes, listVocabSets, reviewMistake, updateMistake, updateWord } from './store';
import { getExam } from './exam';

const MistakeQuery = z.strictObject({
  category: z.enum(MISTAKE_CATEGORIES).optional(),
  status: z.enum(['active', 'mastered']).optional()
});

export function mountStudyRoutes(api: Router, db: Db): void {
  /* ---------- study plan (Phase 10) ---------- */
  api.get('/plan/today', async (req, res) => { res.json(await today(db, TodayQuery.parse(req.query).date)); });
  api.get('/plan', async (_req, res) => { res.json(await getPlan(db)); });
  api.patch('/plan/blocks/:id', async (req, res) => { res.json(await updateBlock(db, req.params.id, BlockPatch.parse(req.body ?? {}).status)); });

  /* ---------- mastery ladders (Phase 12) and the Writing Workshop (Phase 18) ---------- */
  api.get('/mastery', async (_req, res) => { res.json(await listMastery(db)); });
  api.get('/workshop', async (_req, res) => { res.json({ chains: await listWorkshop(db) }); });

  /* ---------- the exam: date, targets, current level (Phase 17) ---------- */
  api.get('/exam', async (_req, res) => { res.json(await getExam(db)); });

  // archived pages too: the page keeps them behind "Show archive"
  api.get('/lessons', async (_req, res) => { res.json(await listLessons(db, { includeArchived: true })); });
  api.get('/lessons/:id', async (req, res) => {
    const v = await getLesson(db, req.params.id);
    if (!v) throw notFound('Lesson not found');
    res.json(v);
  });
  api.put('/lessons/:id/archive', async (req, res) => {
    const { archived } = LessonArchiveBody.parse(req.body ?? {});
    if (!(await setLessonArchived(db, req.params.id, archived))) throw notFound('Lesson not found');
    res.json({ ok: true, archived });
  });
  api.put('/lessons/:id/favorite', async (req, res) => {
    const { favorite } = LessonFavoriteBody.parse(req.body ?? {});
    if (!(await setLessonFavorite(db, req.params.id, favorite))) throw notFound('Lesson not found');
    res.json({ ok: true, favorite });
  });

  /* ---------- lesson folders (Phase 16) ---------- */
  api.get('/lesson-folders', async (_req, res) => { res.json(await listFolders(db)); });
  api.post('/lesson-folders', async (req, res) => { res.status(201).json(await createFolder(db, req.body ?? {})); });
  api.patch('/lesson-folders/:id', async (req, res) => {
    if (!isUuid(req.params.id)) throw notFound('Folder not found');
    await updateFolder(db, req.params.id, req.body ?? {});
    res.json({ ok: true });
  });
  api.delete('/lesson-folders/:id', async (req, res) => {
    if (!isUuid(req.params.id)) throw notFound('Folder not found');
    await deleteFolder(db, req.params.id);
    res.json({ ok: true });
  });
  api.put('/lessons/:id/folders', async (req, res) => {
    const { folderIds } = LessonFoldersBody.parse(req.body ?? {});
    res.json({ ok: true, folders: await setLessonFolders(db, req.params.id, folderIds) });
  });

  api.get('/vocab/sets', async (_req, res) => { res.json(await listVocabSets(db)); });
  api.get('/vocab/sets/:id', async (req, res) => {
    const v = await getVocabSet(db, req.params.id);
    if (!v) throw notFound('Vocabulary set not found');
    res.json(v);
  });
  /** "Test me": a quiz made from the set (an unused one is reused) */
  api.post('/vocab/sets/:id/quiz', async (req, res) => { res.json(await makeQuiz(db, req.params.id)); });
  /** the owner marks a word (flashcards, table) */
  api.patch('/vocab/sets/:id/words', async (req, res) => {
    const p = WordPatch.parse(req.body ?? {});
    res.json(await updateWord(db, req.params.id, p.word, { ...(p.status ? { status: p.status } : {}), ...(p.timesMissed !== undefined ? { timesMissed: p.timesMissed } : {}) }));
  });

  api.get('/mistakes', async (req, res) => {
    const q = MistakeQuery.parse(req.query);
    res.json(await listMistakes(db, { ...(q.category ? { category: q.category as MistakeCategory } : {}), ...(q.status ? { status: q.status } : {}) }));
  });
  api.patch('/mistakes/:id', async (req, res) => {
    if (!z.uuid().safeParse(req.params.id).success) throw notFound('Mistake not found');
    res.json(await updateMistake(db, req.params.id, MistakePatch.parse(req.body ?? {})));
  });
  api.post('/mistakes/:id/review', async (req, res) => {
    if (!z.uuid().safeParse(req.params.id).success) throw notFound('Mistake not found');
    const b = MistakeReviewBody.parse(req.body ?? {});
    res.json(await reviewMistake(db, req.params.id, b.correct, b.today));
  });
}
