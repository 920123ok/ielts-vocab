import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { openDb } from '../src/db/db';
import { addText, getChapter, getNotes, listTexts, removeText, saveNote, savePlace } from '../src/read/shelf';

const book = (title: string) => ({ title, author: 'A', chapters: [{ title: 'One', blocks: [{ kind: 'text' as const, text: 'Hello there.' }] }, { title: 'Two', blocks: [] }] });
const note = { units: [{ start: 0, end: 5, zh: '哈囉', pos: '', key: false }], hard: [] };

it('存進書架，重開後仍在，新加入的在前', async () => {
  const db = await openDb('shelf');
  await addText(db, book('Old'), new Date(2027, 0, 1));
  const id = await addText(db, book('New'), new Date(2027, 0, 2));
  db.close();
  const again = await openDb('shelf');
  expect((await listTexts(again)).map((t) => t.title)).toEqual(['New', 'Old']);
  expect((await listTexts(again))[0]).toMatchObject({ id, chapterTitles: ['One', 'Two'], place: { chapter: 0, block: 0 }, consent: false });
  expect((await getChapter(again, id, 0))?.blocks[0]?.text).toBe('Hello there.');
});

it('記得讀到哪裡', async () => {
  const db = await openDb('place');
  const id = await addText(db, book('B'), new Date());
  await savePlace(db, id, { chapter: 1, block: 7 });
  expect((await listTexts(db))[0]!.place).toEqual({ chapter: 1, block: 7 });
});

it('註解依章節分開存，刪書時一起刪，不動到別的書', async () => {
  const db = await openDb('notes');
  const a = await addText(db, book('A'), new Date(2027, 0, 1));
  const b = await addText(db, book('B'), new Date(2027, 0, 2));
  await saveNote(db, a, 0, 3, note);
  await saveNote(db, a, 1, 0, note);
  await saveNote(db, b, 0, 0, note);
  expect(await getNotes(db, a, 0)).toEqual(new Map([[3, note]]));
  await removeText(db, a);
  expect(await listTexts(db)).toHaveLength(1);
  expect(await getChapter(db, a, 0)).toBeUndefined();
  expect((await getNotes(db, a, 0)).size + (await getNotes(db, a, 1)).size).toBe(0);
  expect((await getNotes(db, b, 0)).size).toBe(1);
});
