import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Annotation } from '../read/annotate';
import type { Chapter } from '../read/epub';
import type { ImportJob } from '../read/import-jobs';
import type { Line } from '../read/lines';
import type { TextInfo } from '../read/shelf';
import type { Progress, ReviewLog } from '../study/schedule';
import { dayKey } from '../study/day';
import type { StudyDay } from '../study/stats';
import type { Card } from '../types';
import type { Video } from '../listen/videos';
import type { Essay } from '../write/essays';
import type { Attempt, Paper, PaperFile } from '../exam/papers';

interface Schema extends DBSchema {
  cards: { key: string; value: Card };
  meta: { key: string; value: unknown };
  progress: { key: string; value: Progress };
  logs: { key: string; value: ReviewLog };
  texts: { key: string; value: TextInfo };
  chapters: { key: [id: string, chapter: number]; value: Chapter };
  notes: { key: [id: string, chapter: number, block: number]; value: Annotation };
  days: { key: string; value: StudyDay };
  papers: { key: string; value: Paper };
  essays: { key: string; value: Essay };
  videos: { key: string; value: Video };
  /** 聽力用的音檔和影片檔，和清單分開存。 */
  media: { key: string; value: Blob };
  /** 做到一半的匯入，關掉再開可以接著做。 */
  imports: { key: string; value: ImportJob };
  lines: { key: string; value: Line; indexes: { text: string } };
  /** 題本的 PDF 和音檔，和清單分開存，列清單時不必讀出來。 */
  files: { key: string; value: PaperFile; indexes: { paper: string } };
  attempts: { key: string; value: Attempt; indexes: { paper: string } };
}

export type Db = IDBPDatabase<Schema>;

/** 改動資料結構時把版本加一，並在 upgrade 補一段，舊資料才不會遺失。 */
const VERSION = 10;

export function openDb(name = 'ielts-vocab'): Promise<Db> {
  return openDB<Schema>(name, VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('cards', { keyPath: 'id' });
        db.createObjectStore('meta');
      }
      if (oldVersion < 2) {
        db.createObjectStore('progress', { keyPath: 'cardId' });
        db.createObjectStore('logs', { keyPath: 'id' });
      }
      if (oldVersion < 3) {
        db.createObjectStore('texts', { keyPath: 'id' });
        db.createObjectStore('chapters');
        db.createObjectStore('notes');
      }
      if (oldVersion < 4) db.createObjectStore('days', { keyPath: 'day' });
      if (oldVersion < 5) {
        db.createObjectStore('papers', { keyPath: 'id' });
        db.createObjectStore('files', { keyPath: 'id' }).createIndex('paper', 'paperId');
        db.createObjectStore('attempts', { keyPath: 'id' }).createIndex('paper', 'paperId');
      }
      if (oldVersion < 6) db.createObjectStore('essays', { keyPath: 'id' });
      if (oldVersion < 7) db.createObjectStore('videos', { keyPath: 'id' });
      if (oldVersion < 8) db.createObjectStore('lines', { keyPath: 'id' }).createIndex('text', 'text');
      if (oldVersion < 9) db.createObjectStore('media');
      if (oldVersion < 10) db.createObjectStore('imports', { keyPath: 'id' });
    },
    // 另一個視窗要升級資料結構時讓路，否則它會一直等
    blocking(_current, _next, event) {
      (event.target as IDBDatabase).close();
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

/** 進度和紀錄一起成功或一起失敗。立刻 commit，評完分馬上關掉 app 也不會遺失。 */
export async function saveReview(db: Db, progress: Progress, log: ReviewLog): Promise<void> {
  const tx = db.transaction(['progress', 'logs'], 'readwrite');
  void tx.objectStore('progress').put(progress);
  void tx.objectStore('logs').put(log);
  tx.commit();
  await tx.done;
}

/** 刪掉的紀錄留個記號，同步時才不會又從另一台回來。 */
const GONE = 'gone:';
export const goneKey = (what: string) => GONE + what;
export const goneRange = () => IDBKeyRange.bound(GONE, `${GONE}\uffff`);
export const undoneKey = (cardId: string, at: Date) => `progress/${cardId}@${at.getTime()}`;

/** previous 是評分前的進度；新卡沒有，直接刪掉。 */
export async function undoReview(db: Db, log: ReviewLog, previous: Progress | undefined): Promise<void> {
  const tx = db.transaction(['progress', 'logs', 'meta'], 'readwrite');
  void tx.objectStore('meta').put(true, goneKey(`logs/${log.id}`));
  void tx.objectStore('meta').put(true, goneKey(undoneKey(log.cardId, log.at)));
  if (previous) void tx.objectStore('progress').put(previous);
  else void tx.objectStore('progress').delete(log.cardId);
  void tx.objectStore('logs').delete(log.id);
  tx.commit();
  await tx.done;
}

/** 把這次的時間和字數加到那一天。讀和寫在同一個交易，兩個視窗同時記也不會少算。 */
export async function addStudy(db: Db, change: Partial<Omit<StudyDay, 'day'>>, now: Date): Promise<void> {
  const tx = db.transaction('days', 'readwrite');
  const day = dayKey(now);
  const old = (await tx.store.get(day)) ?? { day, reading: 0, review: 0, words: 0, lookups: 0 };
  void tx.store.put({
    day,
    reading: old.reading + (change.reading ?? 0),
    review: old.review + (change.review ?? 0),
    ...((old.practice || change.practice) && { practice: (old.practice ?? 0) + (change.practice ?? 0) }),
    words: old.words + (change.words ?? 0),
    lookups: old.lookups + (change.lookups ?? 0),
  });
  tx.commit();
  await tx.done;
}
