import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { openDb } from '../src/db/db';
import { addText, finish, getChapter, getNotes, isArticle, listTexts, removeText, saveArticle, saveNote, savePlace, setTopic } from '../src/read/shelf';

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

it('文章庫的文章帶出處，不會混進「我的書」；讀完記下日期', async () => {
  const db = await openDb('library');
  const article = {
    id: 'fym-1', source: 'fym' as const, title: 'Sleep', date: '2026-01-02', added: '2026-12-29', topic: '健康' as const, pic: 'bed', tier: 1 as const, score: 0.4, words: 3,
    authors: 'Ann Lee, Bo Wu', url: 'https://kids.frontiersin.org/1', blocks: [{ kind: 'text' as const, text: 'We all sleep.', zh: '我們都要睡覺。' }], glossary: [{ term: 'Sleep', en: 'rest' }],
  };
  const text = await saveArticle(db, article, new Date(2027, 0, 1));
  expect(text).toMatchObject({ id: 'lib:fym-1', author: 'Ann Lee, Bo Wu', consent: true, article: { source: 'fym', url: article.url, glossary: article.glossary } });
  expect((await getChapter(db, text.id, 0))?.blocks[0]?.zh).toBe('我們都要睡覺。');
  expect(isArticle(text)).toBe(true);
  await finish(db, text.id, new Date(2027, 0, 3));
  expect((await listTexts(db))[0]!.finished).toEqual(new Date(2027, 0, 3));
  // 再存一次不會蓋掉讀到的位置
  await savePlace(db, text.id, { chapter: 0, block: 4 });
  expect((await saveArticle(db, article, new Date(2027, 0, 5))).place.block).toBe(4);
});

it('關掉文章馬上改主題，讀完的紀錄和位置還在', async () => {
  const db = await openDb(crypto.randomUUID());
  const id = await addText(db, { title: 'Coral', author: '', chapters: [{ title: 'Coral', blocks: [{ kind: 'text', text: 'Reefs.' }] }] }, new Date());
  const [before] = await listTexts(db); // 書架上還沒更新的那一份
  await savePlace(db, id, { chapter: 0, block: 3 });
  await finish(db, id, new Date(5));
  await setTopic(db, before!, '科技');
  expect((await listTexts(db))[0]).toMatchObject({ topic: '科技', finished: new Date(5), place: { chapter: 0, block: 3 } });
});
