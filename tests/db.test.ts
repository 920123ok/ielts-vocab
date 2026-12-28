import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { SEED_CARDS } from '../src/data/seed';
import { allCards, openDb, seedOnce } from '../src/db/db';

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
