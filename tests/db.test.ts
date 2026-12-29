import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { SEED_CARDS } from '../src/data/seed';
import { openDB } from 'idb';
import { addStudy, allCards, openDb, saveReview, seedOnce, undoReview } from '../src/db/db';
import { loadScheduler } from '../src/study/schedule';

it('放入示範卡，依字母排序，重開後仍在', async () => {
  const db = await openDb('persist');
  await seedOnce(db, SEED_CARDS);
  db.close();
  const cards = await allCards(await openDb('persist'));
  expect(cards).toHaveLength(50);
  expect(cards[0]!.word).toBe('affluent');
});

it('第二次不會重放，刪掉的卡不會回來', async () => {
  const db = await openDb('once');
  await seedOnce(db, SEED_CARDS);
  await db.delete('cards', 'seed-mitigate');
  await seedOnce(db, SEED_CARDS);
  expect(await allCards(db)).toHaveLength(49);
});

it('複習結果重開後還能繼續排程', async () => {
  const scheduler = await loadScheduler();
  const now = new Date(2027, 0, 1, 9);
  const { progress, log } = scheduler.rate({ cardId: 'a', rating: 3, mode: 'meaning', now });
  const db = await openDb('review');
  await saveReview(db, progress, log);
  db.close();
  const reopened = await openDb('review');
  const [stored] = await reopened.getAll('progress');
  expect(stored).toEqual(progress);
  expect(await reopened.getAll('logs')).toEqual([log]);
  const next = scheduler.rate({ cardId: 'a', progress: stored!, rating: 3, mode: 'meaning', now: stored!.srs.dueAt });
  expect(next.progress.srs.reps).toBe(2);
});

it('復原會還原進度並刪掉那筆紀錄', async () => {
  const scheduler = await loadScheduler();
  const now = new Date(2027, 0, 1, 9);
  const db = await openDb('undo');
  const one = scheduler.rate({ cardId: 'a', rating: 3, mode: 'meaning', now });
  await saveReview(db, one.progress, one.log);
  const two = scheduler.rate({ cardId: 'a', progress: one.progress, rating: 1, mode: 'meaning', now: one.progress.srs.dueAt });
  await saveReview(db, two.progress, two.log);
  await undoReview(db, two.log, one.progress);
  expect(await db.getAll('progress')).toEqual([one.progress]);
  expect(await db.getAll('logs')).toEqual([one.log]);
  await undoReview(db, one.log, undefined);
  expect(await db.count('progress')).toBe(0);
  expect(await db.count('logs')).toBe(0);
});

it('從第 1 版升級，原本的卡片還在', async () => {
  const old = await openDB('upgrade', 1, {
    upgrade(db) {
      db.createObjectStore('cards', { keyPath: 'id' });
      db.createObjectStore('meta');
    },
  });
  await old.put('cards', SEED_CARDS[0]);
  old.close();
  const db = await openDb('upgrade');
  expect(await db.getAll('cards')).toEqual([SEED_CARDS[0]]);
  expect(await db.getAll('progress')).toEqual([]);
});

it('每天的學習時間會累加，同時寫入也不會少算', async () => {
  const db = await openDb('days');
  const now = new Date(2027, 0, 5, 9);
  await Promise.all([addStudy(db, { reading: 30, words: 50 }, now), addStudy(db, { reading: 15, lookups: 1 }, now), addStudy(db, { review: 5 }, now)]);
  await addStudy(db, { review: 8 }, new Date(2027, 0, 6, 9));
  expect(await db.getAll('days')).toEqual([
    { day: '2027-01-05', reading: 45, review: 5, words: 50, lookups: 1 },
    { day: '2027-01-06', reading: 0, review: 8, words: 0, lookups: 0 },
  ]);
});
