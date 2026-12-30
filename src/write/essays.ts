import type { Db } from '../db/db';
import type { Review } from './review';

export interface Essay {
  id: string;
  task: 1 | 2;
  prompt: string;
  text: string;
  startedAt: Date;
  updatedAt: Date;
  /** 寫了幾秒；關掉就停。 */
  seconds: number;
  review?: Review;
}

export const TASKS = { 1: { minutes: 20, words: 150 }, 2: { minutes: 40, words: 250 } } as const;

export const newEssay = (task: 1 | 2, prompt: string, now: Date, text = ''): Essay => ({ id: crypto.randomUUID(), task, prompt, text, startedAt: now, updatedAt: now, seconds: 0 });
export const listEssays = async (db: Db): Promise<Essay[]> => (await db.getAll('essays')).sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
/** 馬上 commit，存到一半關掉 app 也寫得進去。 */
export async function saveEssay(db: Db, essay: Essay): Promise<void> {
  const tx = db.transaction('essays', 'readwrite');
  void tx.store.put(essay);
  tx.commit();
  await tx.done;
}
export const removeEssay = (db: Db, id: string): Promise<void> => db.delete('essays', id);
