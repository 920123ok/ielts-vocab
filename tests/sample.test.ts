import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { SAMPLE, SAMPLE_ID, SAMPLE_NOTES } from '../src/data/sample';
import { openDb } from '../src/db/db';
import { unitAt } from '../src/read/annotate';
import { seedSample } from '../src/read/seed-sample';
import { addText, getNotes, listTexts, removeText, saveNote } from '../src/read/shelf';

it('示範文章每一個字都有註解，難句都對得上', () => {
  const missing = SAMPLE.chapters[0]!.blocks.flatMap(({ text }, index) =>
    [...text.matchAll(/[A-Za-z]+/g)].filter((word) => !unitAt(SAMPLE_NOTES[index], word.index)).map((word) => word[0]),
  );
  expect(missing).toEqual([]);
  expect(SAMPLE_NOTES.map((note) => note.hard.map((hard) => hard.level))).toEqual([['B2'], ['C1'], []]);
});

const levels = async (db: Awaited<ReturnType<typeof openDb>>) => [...(await getNotes(db, SAMPLE_ID, 0)).values()].flatMap((note) => note.hard.map((hard) => hard.level));

it('第一次開啟時放上書架，刪掉後不再出現', async () => {
  const db = await openDb('sample-new');
  await seedSample(db);
  expect(await levels(db)).toEqual(['B2', 'C1']);
  await removeText(db, SAMPLE_ID);
  await seedSample(db);
  expect(await listTexts(db)).toEqual([]);
});

it('舊版裝過的示範文章補上難句等級，已刪除的不補回', async () => {
  const db = await openDb('sample-old');
  await addText(db, SAMPLE, new Date(0), SAMPLE_ID);
  await saveNote(db, SAMPLE_ID, 0, 0, { units: [], hard: [{ start: 0, end: 1, zh: '', parts: [] }] });
  await db.put('meta', true, 'sample');
  await seedSample(db);
  expect(await levels(db)).toEqual(['B2', 'C1']);

  const deleted = await openDb('sample-deleted');
  await deleted.put('meta', true, 'sample');
  await seedSample(deleted);
  expect((await listTexts(deleted)).length + (await levels(deleted)).length).toBe(0);
});
