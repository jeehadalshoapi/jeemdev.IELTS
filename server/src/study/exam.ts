/*
 * The exam (Phase 17): the test date, target bands and the current band per skill, in one row (id 1).
 * Claude keeps it up to date (set_exam) after each real result; the dashboard shows the countdown and the level.
 */
import { ExamInput, type ExamInfo } from '@ielts/shared';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { examSettings } from '../db/schema';

const EMPTY: Omit<ExamInfo, 'updatedAt'> = { name: null, testDate: null, targets: {}, level: {} };

export async function getExam(db: Db): Promise<ExamInfo> {
  const [row] = await db.select().from(examSettings).where(eq(examSettings.id, 1)).limit(1);
  return row ? { ...EMPTY, ...row.data, updatedAt: row.updatedAt.toISOString() } : { ...EMPTY, updatedAt: null };
}

/** merges the changes: a field given replaces the old one, null removes it; targets and level merge per skill */
export async function setExam(db: Db, input: unknown): Promise<ExamInfo> {
  const c = ExamInput.parse(input);
  const { updatedAt: _, ...cur } = await getExam(db);
  const next: Omit<ExamInfo, 'updatedAt'> = { ...cur, targets: { ...cur.targets }, level: { ...cur.level } };
  if (c.name !== undefined) next.name = c.name;
  if (c.testDate !== undefined) next.testDate = c.testDate;
  for (const [k, v] of Object.entries(c.targets ?? {}) as Array<[keyof ExamInfo['targets'], number | null | undefined]>) {
    if (v === null) delete next.targets[k]; else if (v !== undefined) next.targets[k] = v;
  }
  for (const [k, v] of Object.entries(c.level ?? {}) as Array<[keyof ExamInfo['level'], ExamInfo['level'][keyof ExamInfo['level']] | null | undefined]>) {
    if (v === null) delete next.level[k]; else if (v !== undefined) next.level[k] = v;
  }
  const now = new Date();
  await db.insert(examSettings).values({ id: 1, data: next, updatedAt: now })
    .onConflictDoUpdate({ target: examSettings.id, set: { data: next, updatedAt: now } });
  return { ...next, updatedAt: now.toISOString() };
}
