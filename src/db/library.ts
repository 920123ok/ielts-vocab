import { useEffect } from 'preact/hooks';
import { SEED_CARDS } from '../data/seed';
import { createStore } from '../lib/store';
import { loadScheduler, type Mode, type Progress, type Rating, type ReviewLog, type Scheduler } from '../study/schedule';
import type { Card } from '../types';
import { seedSample } from '../read/seed-sample';
import { importBackup } from './backup';
import { allCards, openDb, saveReview, seedOnce, undoReview, type Db } from './db';

export interface ReadyLibrary {
  status: 'ready';
  db: Db;
  scheduler: Scheduler;
  cards: Card[];
  progress: ReadonlyMap<string, Progress>;
}

export type Library = { status: 'loading' | 'error' } | ReadyLibrary;

const library = createStore<Library>({ status: 'loading' });
let loading = false;

export const currentDb = (): Db | null => {
  const state = library.get();
  return state.status === 'ready' ? state.db : null;
};

async function load(): Promise<void> {
  if (loading || library.get().status === 'ready') return;
  loading = true;
  try {
    const [db, scheduler] = await Promise.all([openDb(), loadScheduler()]);
    await seedOnce(db, SEED_CARDS);
    await seedSample(db);
    const [cards, progress] = await Promise.all([allCards(db), db.getAll('progress')]);
    void import('../read/import-jobs').then(({ resumeImports }) => resumeImports(db)).catch(console.error);
    library.set({ status: 'ready', db, scheduler, cards, progress: new Map(progress.map((p) => [p.cardId, p])) });
  } catch (error) {
    console.error(error);
    library.set({ status: 'error' }); // 下次進入畫面時重試
  } finally {
    loading = false;
  }
}

/** 卡片和進度。第一次用到時才從資料庫讀取。 */
export function useLibrary(): Library {
  useEffect(() => void load(), []);
  return library.use();
}

function ready() {
  const state = library.get();
  if (state.status !== 'ready') throw new Error('資料還沒讀完');
  return state;
}

function setProgress(cardId: string, value: Progress | undefined) {
  const state = ready();
  const progress = new Map(state.progress);
  if (value) progress.set(cardId, value);
  else progress.delete(cardId);
  library.set({ ...state, progress });
}

/** 同一個字只留一張，已經有的不覆蓋。 */
export async function addCard(card: Omit<Card, 'id'>): Promise<{ card: Card; isNew: boolean }> {
  const state = ready();
  const existing = findCard(state.cards, card.word);
  if (existing) return { card: existing, isNew: false };
  const added = { ...card, id: `my-${card.word.toLowerCase()}` };
  await state.db.put('cards', added);
  library.set({ ...state, cards: await allCards(state.db) });
  return { card: added, isNew: true };
}

/** 改寫一張已經有的卡。 */
export async function updateCard(card: Card): Promise<void> {
  const state = ready();
  await state.db.put('cards', card);
  library.set({ ...ready(), cards: await allCards(state.db) });
}

/** 一次加很多張，全部成功才寫入。回傳實際加了幾張。 */
export async function addCards(cards: readonly Omit<Card, 'id'>[]): Promise<number> {
  const state = ready();
  const known = new Set(state.cards.map(({ word }) => word.toLowerCase()));
  const added = cards.filter(({ word }) => !known.has(word.toLowerCase()));
  const tx = state.db.transaction('cards', 'readwrite');
  for (const card of added) void tx.store.put({ ...card, id: `my-${card.word.toLowerCase()}` });
  await tx.done;
  library.set({ ...ready(), cards: await allCards(state.db) });
  return added.length;
}

/** 句型卡：把自己寫的句子存在卡片上。 */
export async function saveMine(cardId: string, mine: string): Promise<void> {
  const state = ready();
  const card = state.cards.find(({ id }) => id === cardId);
  if (!card?.pattern) return;
  await state.db.put('cards', { ...card, pattern: { ...card.pattern, mine } });
  library.set({ ...ready(), cards: await allCards(state.db) });
}

/** 加入內建句型；已經有的不覆蓋。 */
export async function addPatterns(cards: readonly Card[]): Promise<void> {
  const state = ready();
  const known = new Set(state.cards.map(({ id }) => id));
  const tx = state.db.transaction('cards', 'readwrite');
  for (const card of cards) if (!known.has(card.id)) void tx.store.put(card);
  await tx.done;
  library.set({ ...ready(), cards: await allCards(state.db) });
}

/** 資料庫被同步改過，重新讀出卡片和進度。 */
export async function reload(): Promise<void> {
  const { db } = ready();
  const [cards, progress] = await Promise.all([allCards(db), db.getAll('progress')]);
  library.set({ ...ready(), cards, progress: new Map(progress.map((item) => [item.cardId, item])) });
}

/** 把備份併進這台裝置，再重新讀出卡片和進度。 */
export async function restoreBackup(input: string): Promise<{ cards: number; progress: number }> {
  const { db } = ready();
  const added = await importBackup(db, input);
  await reload();
  return added;
}

export const findCard = (cards: readonly Card[], word: string) => cards.find((card) => card.word.toLowerCase() === word.toLowerCase());

export interface Answered {
  log: ReviewLog;
  previous: Progress | undefined;
}

export async function answerCard(cardId: string, rating: Rating, mode: Mode, now: Date): Promise<Answered> {
  const { db, scheduler, progress } = ready();
  const previous = progress.get(cardId);
  const result = scheduler.rate({ cardId, progress: previous, rating, mode, now });
  await saveReview(db, result.progress, result.log);
  setProgress(cardId, result.progress);
  return { log: result.log, previous };
}

export async function undoAnswer({ log, previous }: Answered): Promise<void> {
  await undoReview(ready().db, log, previous);
  setProgress(log.cardId, previous);
}
