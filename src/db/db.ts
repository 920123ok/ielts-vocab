import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Card } from '../types';

interface Schema extends DBSchema {
  cards: { key: string; value: Card };
  meta: { key: string; value: unknown };
}

export type Db = IDBPDatabase<Schema>;

/** 改動資料結構時把版本加一，並在 upgrade 補一段，舊資料才不會遺失。 */
const VERSION = 1;

export function openDb(name = 'ielts-vocab'): Promise<Db> {
  return openDB<Schema>(name, VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('cards', { keyPath: 'id' });
        db.createObjectStore('meta');
      }
    },
  });
}

/** 第一次開啟時放入示範卡；之後不再重放，使用者的改動才會保留。 */
export async function seedOnce(db: Db, cards: readonly Card[]): Promise<void> {
  const tx = db.transaction(['cards', 'meta'], 'readwrite');
  if (!(await tx.objectStore('meta').get('seeded'))) {
    for (const card of cards) void tx.objectStore('cards').put(card);
    void tx.objectStore('meta').put(true, 'seeded');
  }
  await tx.done;
}

export async function allCards(db: Db): Promise<Card[]> {
  const cards = await db.getAll('cards');
  return cards.sort((a, b) => a.word.localeCompare(b.word, 'en'));
}
