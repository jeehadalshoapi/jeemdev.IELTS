/*
 * The owner's lesson folders (Phase 16). A lesson can be in several folders; deleting a folder never deletes a lesson.
 * Used by the website (Lessons page) and by the connector (list_lessons shows folder names, add_to_folder files lessons).
 */
import { FOLDER_COLORS, FolderInput, FolderPatch, type FolderColor, type LessonFolder } from '@ielts/shared';
import { and, asc, count, eq, inArray } from 'drizzle-orm';
import type { Db } from '../db/client';
import { lessonFolderItems, lessonFolders, lessons } from '../db/schema';
import { HttpError } from '../http/errors';

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export async function listFolders(db: Db): Promise<LessonFolder[]> {
  const rows = await db.select().from(lessonFolders).orderBy(asc(lessonFolders.createdAt), asc(lessonFolders.name));
  const counts = await db.select({ folderId: lessonFolderItems.folderId, n: count() }).from(lessonFolderItems).groupBy(lessonFolderItems.folderId);
  const n = new Map(counts.map(c => [c.folderId, Number(c.n)]));
  return rows.map(r => ({ id: r.id, name: r.name, color: r.color as FolderColor, count: n.get(r.id) ?? 0, createdAt: r.createdAt.toISOString() }));
}

/** lesson id -> ids of its folders */
export async function folderIdsByLesson(db: Db): Promise<Map<string, string[]>> {
  const rows = await db.select({ lessonId: lessonFolderItems.lessonId, folderId: lessonFolderItems.folderId }).from(lessonFolderItems)
    .innerJoin(lessonFolders, eq(lessonFolders.id, lessonFolderItems.folderId)).orderBy(asc(lessonFolders.createdAt));
  const m = new Map<string, string[]>();
  for (const r of rows) m.set(r.lessonId, [...(m.get(r.lessonId) ?? []), r.folderId]);
  return m;
}

async function assertNameFree(db: Db, name: string, exceptId?: string): Promise<void> {
  const clash = (await db.select({ id: lessonFolders.id, name: lessonFolders.name }).from(lessonFolders)).find(f => sameName(f.name, name) && f.id !== exceptId);
  if (clash) throw new HttpError(409, 'folder_exists', `You already have a folder called "${clash.name}".`);
}

export async function createFolder(db: Db, input: unknown): Promise<LessonFolder> {
  const { name, color } = FolderInput.parse(input);
  await assertNameFree(db, name);
  // no colour given: the first one not used yet, so folders look different from each other
  const used = new Set((await db.select({ color: lessonFolders.color }).from(lessonFolders)).map(r => r.color));
  const pick = color ?? FOLDER_COLORS.find(c => !used.has(c)) ?? FOLDER_COLORS[used.size % FOLDER_COLORS.length]!;
  const [row] = await db.insert(lessonFolders).values({ name, color: pick }).returning();
  return { id: row!.id, name: row!.name, color: row!.color as FolderColor, count: 0, createdAt: row!.createdAt.toISOString() };
}

export async function updateFolder(db: Db, id: string, input: unknown): Promise<void> {
  const patch = FolderPatch.parse(input);
  if (patch.name !== undefined) await assertNameFree(db, patch.name, id);
  if (!Object.keys(patch).length) return;
  const done = await db.update(lessonFolders).set(patch).where(eq(lessonFolders.id, id)).returning({ id: lessonFolders.id });
  if (!done.length) throw new HttpError(404, 'not_found', 'Folder not found');
}

/** the lessons stay; only the folder and its list go */
export async function deleteFolder(db: Db, id: string): Promise<void> {
  const done = await db.delete(lessonFolders).where(eq(lessonFolders.id, id)).returning({ id: lessonFolders.id });
  if (!done.length) throw new HttpError(404, 'not_found', 'Folder not found');
}

/** set the full list of folders a lesson is in */
export async function setLessonFolders(db: Db, lessonId: string, folderIds: string[]): Promise<string[]> {
  const [lesson] = await db.select({ id: lessons.id }).from(lessons).where(eq(lessons.id, lessonId)).limit(1);
  if (!lesson) throw new HttpError(404, 'not_found', 'Lesson not found');
  const wanted = [...new Set(folderIds)];
  const known = wanted.length ? (await db.select({ id: lessonFolders.id }).from(lessonFolders).where(inArray(lessonFolders.id, wanted))).map(r => r.id) : [];
  if (known.length !== wanted.length) throw new HttpError(400, 'unknown_folder', 'One of these folders does not exist any more. Reload the page.');
  await db.transaction(async tx => {
    const have = (await tx.select({ folderId: lessonFolderItems.folderId }).from(lessonFolderItems).where(eq(lessonFolderItems.lessonId, lessonId))).map(r => r.folderId);
    const drop = have.filter(f => !wanted.includes(f));
    if (drop.length) await tx.delete(lessonFolderItems).where(and(eq(lessonFolderItems.lessonId, lessonId), inArray(lessonFolderItems.folderId, drop)));
    const add = wanted.filter(f => !have.includes(f));
    if (add.length) await tx.insert(lessonFolderItems).values(add.map(folderId => ({ folderId, lessonId })));
  });
  return wanted;
}

/**
 * The connector's add_to_folder: file lessons into a folder found by name (any letter case), creating it when
 * missing; with remove, take them out instead. Unknown lesson ids are reported, not fatal.
 */
export async function fileLessons(db: Db, a: { folder: string; lessonIds: string[]; remove?: boolean; color?: FolderColor }):
  Promise<{ folder: LessonFolder; created: boolean; changed: string[]; unknownLessons: string[] }> {
  let folder = (await listFolders(db)).find(f => sameName(f.name, a.folder));
  let created = false;
  if (!folder) {
    if (a.remove) throw new HttpError(404, 'not_found', `There is no folder called "${a.folder}".`);
    folder = await createFolder(db, { name: a.folder, ...(a.color ? { color: a.color } : {}) });
    created = true;
  } else if (a.color && a.color !== folder.color) {
    await updateFolder(db, folder.id, { color: a.color });
  }
  const ids = [...new Set(a.lessonIds)];
  const existing = ids.length ? (await db.select({ id: lessons.id }).from(lessons).where(inArray(lessons.id, ids))).map(r => r.id) : [];
  const unknownLessons = ids.filter(i => !existing.includes(i));
  let changed: string[] = [];
  if (existing.length) {
    if (a.remove) {
      changed = (await db.delete(lessonFolderItems).where(and(eq(lessonFolderItems.folderId, folder.id), inArray(lessonFolderItems.lessonId, existing)))
        .returning({ id: lessonFolderItems.lessonId })).map(r => r.id);
    } else {
      changed = (await db.insert(lessonFolderItems).values(existing.map(lessonId => ({ folderId: folder.id, lessonId }))).onConflictDoNothing()
        .returning({ id: lessonFolderItems.lessonId })).map(r => r.id);
    }
  }
  const fresh = (await listFolders(db)).find(f => f.id === folder.id)!;
  return { folder: fresh, created, changed, unknownLessons };
}

/** folder id -> name, for the connector (ids mean nothing to Claude) */
export async function folderNames(db: Db): Promise<Map<string, string>> {
  return new Map((await db.select({ id: lessonFolders.id, name: lessonFolders.name }).from(lessonFolders)).map(r => [r.id, r.name]));
}
