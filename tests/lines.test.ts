import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { openDb } from '../src/db/db';
import { deleteLine, getLines, lay, notesText, saveLines, type Line } from '../src/read/lines';
import { addText, removeText } from '../src/read/shelf';

const line = (id: string, start: number, end: number, more: Partial<Line> = {}): Line => ({ id, text: 'a', chapter: 0, block: 0, start, end, quote: '', colour: 1, note: '', at: new Date(2027, 0, 1), ...more });
const TEXT = 'One two three four five.';

it('新的線和舊的重疊就併成一條，用新的顏色，筆記都留著', () => {
  const old = [line('a', 0, 7, { note: '甲' }), line('b', 8, 13, { note: '乙' }), line('c', 19, 23)];
  const { line: merged, gone } = lay(old, line('n', 4, 10, { colour: 2 }), TEXT);
  expect(merged).toMatchObject({ id: 'n', start: 0, end: 13, colour: 2, note: '甲\n乙', quote: 'One two three' });
  expect(gone).toEqual(['a', 'b']);
});

it('只是相鄰，或在別段、別章，就各自留著', () => {
  const old = [line('a', 0, 4), line('b', 4, 7, { block: 1 }), line('c', 4, 7, { chapter: 1 })];
  expect(lay(old, line('n', 4, 7), TEXT)).toEqual({ line: line('n', 4, 7, { quote: 'two' }), gone: [] });
});

it('頭尾選到空白會去掉', () => expect(lay([], line('n', 3, 8), TEXT).line).toMatchObject({ start: 4, end: 7, quote: 'two' }));

it('存得住、照文章順序排、刪書時一起刪，不動到別本', async () => {
  const db = await openDb('lines');
  const book = { title: 'B', author: '', chapters: [] };
  await addText(db, book, new Date(), 'a');
  await saveLines(db, [line('2', 5, 9, { block: 3 }), line('3', 0, 2, { chapter: 1 }), line('1', 1, 4, { block: 3 }), line('x', 0, 1, { text: 'b' })], []);
  expect((await getLines(db, 'a')).map(({ id }) => id)).toEqual(['1', '2', '3']);
  await saveLines(db, [line('4', 0, 9, { block: 3 })], ['1', '2']);
  await deleteLine(db, '3');
  expect((await getLines(db, 'a')).map(({ id }) => id)).toEqual(['4']);
  await removeText(db, 'a');
  expect(await getLines(db, 'a')).toEqual([]);
  expect(await getLines(db, 'b')).toHaveLength(1);
});

it('複製成純文字：原文加上自己的筆記', () => {
  expect(notesText('Sleep', [line('a', 0, 3, { quote: 'One' }), line('b', 4, 7, { quote: 'two', note: '第二' })])).toBe('Sleep\n\nOne\n\ntwo\n筆記：第二');
});

it('只選到半個字就補成整個字，縮寫和標點照原樣', () => {
  expect(lay([], line('n', 5, 10), TEXT).line.quote).toBe('two three');
  expect(lay([], line('n', 6, 9), "Well, didn't they?").line.quote).toBe("didn't");
  expect(lay([], line('n', 0, 5), 'Well, no').line.quote).toBe('Well,');
});
