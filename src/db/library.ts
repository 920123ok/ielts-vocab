import { useEffect } from 'preact/hooks';
import { SEED_CARDS } from '../data/seed';
import { createStore } from '../lib/store';
import { loadScheduler, type Mode, type Progress, type Rating, type ReviewLog, type Scheduler } from '../study/schedule';
import type { Card } from '../types';
import { SAMPLE, SAMPLE_ID, SAMPLE_NOTES } from '../data/sample';
import { addText, saveNote } from '../read/shelf';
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

async function load(): Promise<void> {
  if (loading || library.get().status === 'ready') return;
  loading = true;
  try {
    const [db, scheduler] = await Promise.all([openDb(), loadScheduler()]);
    await seedOnce(db, SEED_CARDS);
    if (!(await db.get('meta', 'sample'))) {
      await addText(db, SAMPLE, new Date(0), SAMPLE_ID);
      await Promise.all(SAMPLE_NOTES.map((note, block) => saveNote(db, SAMPLE_ID, 0, block, note)));
      await db.put('meta', true, 'sample');
    }
    const [cards, progress] = await Promise.all([allCards(db), db.getAll('progress')]);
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
