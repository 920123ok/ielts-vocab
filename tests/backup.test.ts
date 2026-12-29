import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { BackupError, exportBackup, importBackup } from '../src/db/backup';
import { addStudy, allCards, openDb, saveReview, type Db } from '../src/db/db';
import { addText, getChapter, saveNote, getNotes } from '../src/read/shelf';
import { loadScheduler } from '../src/study/schedule';
import type { Card } from '../src/types';

const NOW = new Date(2027, 0, 10, 9);
const card = (word: string, more: Partial<Card> = {}): Card => ({
  id: `my-${word}`, word, ipa: '', pos: '', en: '', zh: word, example: '', exampleZh: '', collocations: [], synonyms: [], topics: [], band: null, ...more,
});
let count = 0;
const fresh = () => openDb(`backup-${count++}`);
async function review(db: Db, cardId: string, at: Date) {
  const scheduler = await loadScheduler();
  const { progress, log } = scheduler.rate({ cardId, progress: await db.get('progress', cardId), rating: 3, mode: 'meaning', now: at });
  await saveReview(db, progress, log);
}
const book = { title: '書', author: '', chapters: [{ title: '一', blocks: [{ kind: 'text' as const, text: 'Hello.' }] }] };

it('換一台裝置還原，內容完全一樣', async () => {
  const from = await fresh();
  await from.put('cards', card('a'));
  await review(from, 'my-a', NOW);
  await addStudy(from, { reading: 60, words: 100 }, NOW);
  const id = await addText(from, book, NOW);
  await saveNote(from, id, 0, 0, { units: [], hard: [] });
  const to = await fresh();
  await importBackup(to, await exportBackup(from, NOW));
  for (const store of ['cards', 'progress', 'logs', 'days', 'texts'] as const) expect(await to.getAll(store)).toEqual(await from.getAll(store));
  expect(await getChapter(to, id, 0)).toEqual(book.chapters[0]);
  expect((await getNotes(to, id, 0)).size).toBe(1);
});

it('兩台都背過時合併：進度留比較新的，紀錄都留，重複還原不會多算', async () => {
  const [phone, mac] = [await fresh(), await fresh()];
  for (const db of [phone, mac]) for (const word of ['a', 'b']) await db.put('cards', card(word));
  await review(phone, 'my-a', new Date(2027, 0, 9));
  await review(mac, 'my-a', new Date(2027, 0, 8));
  await review(mac, 'my-b', new Date(2027, 0, 8));
  await addStudy(phone, { reading: 60 }, NOW);
  await addStudy(mac, { reading: 90, review: 30 }, NOW);
  await phone.put('cards', card('c', { zh: '手機的' }));
  await mac.put('cards', card('c', { zh: 'Mac 的' }));
  const backup = await exportBackup(mac, NOW);
  await importBackup(phone, backup);
  await importBackup(phone, backup);
  expect((await phone.get('progress', 'my-a'))!.srs.lastReviewAt).toEqual(new Date(2027, 0, 9));
  expect(await phone.get('progress', 'my-b')).toBeDefined();
  expect(await phone.getAll('logs')).toHaveLength(3);
  expect((await phone.getAll('days'))[0]).toMatchObject({ reading: 90, review: 30 });
  expect((await allCards(phone)).find(({ word }) => word === 'c')!.zh).toBe('手機的');
});

it('不是備份檔或內容壞掉時，什麼都不改', async () => {
  const db = await fresh();
  await db.put('cards', card('a'));
  const good = JSON.parse(await exportBackup(db, NOW)) as Record<string, unknown>;
  const bad = [
    '不是 JSON', '{}', 'null',
    JSON.stringify({ ...good, cards: [{ id: 'x', word: 'x' }] }),
    JSON.stringify({ ...good, cards: [card('b')], progress: [{ cardId: 'my-b', srs: {} }] }),
    JSON.stringify({ ...good, texts: [{ id: 't', title: 't', author: '', addedAt: NOW, chapterTitles: [], place: { chapter: 0, block: 0 }, consent: true, article: { source: 'voa', date: '', url: 'javascript:alert(1)', glossary: [] } }] }),
  ];
  for (const text of bad) await expect(importBackup(db, text)).rejects.toThrow(BackupError);
  expect(await allCards(db)).toHaveLength(1);
  await expect(importBackup(db, JSON.stringify({ ...good, version: 99 }))).rejects.toMatchObject({ reason: 'newer' });
});

it('備份檔裡沒有 Gemini 金鑰', async () => {
  const text = await exportBackup(await fresh(), NOW);
  expect(Object.keys(JSON.parse(text)).sort()).toEqual(['app', 'at', 'cards', 'chapters', 'days', 'essays', 'lines', 'logs', 'notes', 'progress', 'texts', 'version', 'videos']);
});

it('作文一起備份，兩邊都改過的留比較晚的；沒有作文的舊備份照樣能還原', async () => {
  const [phone, mac] = [await fresh(), await fresh()];
  const essay = { id: 'e', task: 2 as const, prompt: '', text: 'old', startedAt: NOW, updatedAt: new Date(2027, 0, 8), seconds: 5 };
  await phone.put('essays', essay);
  await mac.put('essays', { ...essay, text: 'new', updatedAt: new Date(2027, 0, 9) });
  await importBackup(phone, await exportBackup(mac, NOW));
  expect((await phone.get('essays', 'e'))?.text).toBe('new');
  await importBackup(mac, await exportBackup(phone, NOW));
  expect((await mac.get('essays', 'e'))?.updatedAt).toEqual(new Date(2027, 0, 9));
  const { essays: _, ...old } = JSON.parse(await exportBackup(mac, NOW)) as Record<string, unknown>;
  await importBackup(await fresh(), JSON.stringify(old));
});

it('影片字幕一起備份；代號或字幕不對的檔案擋下來', async () => {
  const [from, to] = [await fresh(), await fresh()];
  const video = { id: 'abcdefghijk', title: 't', lines: [{ at: 0, end: null, text: 'Hi.' }], addedAt: NOW, line: 0 };
  await from.put('videos', video);
  const backup = await exportBackup(from, NOW);
  await importBackup(to, backup);
  expect(await to.getAll('videos')).toEqual([video]);
  await expect(importBackup(to, backup.replace('abcdefghijk', '../../evil-'))).rejects.toThrow(BackupError);
});

it('畫線和筆記會備份；這台改過的筆記不會被舊備份蓋掉', async () => {
  const line = { id: 'l', text: 'lib:a', chapter: 0, block: 2, start: 0, end: 4, quote: 'Then', colour: 2 as const, note: '舊', at: new Date(2027, 0, 1) };
  const from = await openDb('lines-from');
  await from.put('lines', line);
  const file = await exportBackup(from, new Date());
  const to = await openDb('lines-to');
  await importBackup(to, file);
  expect(await to.getAll('lines')).toEqual([line]);
  const newer = { ...line, note: '新', at: new Date(2027, 0, 2) };
  await to.put('lines', newer);
  await importBackup(to, file);
  expect(await to.getAll('lines')).toEqual([newer]);
  await expect(importBackup(to, file.replace('"colour":2', '"colour":9'))).rejects.toThrow('invalid');
});
