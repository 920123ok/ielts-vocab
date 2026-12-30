import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { addStudy, openDb, saveReview, undoReview, type Db } from '../src/db/db';
import { addPaper, addWeb, isAway, listAttempts, listPapers, removePaper, saveAttempt, startAttempt, type Paper } from '../src/exam/papers';
import { saveVideo } from '../src/listen/videos';
import { addText } from '../src/read/shelf';
import { loadScheduler } from '../src/study/schedule';
import { allDays, exportRecords, mergeRecords, NewerError } from '../src/sync/records';
import type { Card } from '../src/types';

const DAY = new Date(2027, 0, 10, 9);
const at = (minutes: number) => new Date(DAY.getTime() + minutes * 60_000);
const card = (word: string): Card => ({ id: `my-${word}`, word, ipa: '', pos: '', en: '', zh: word, example: '', exampleZh: '', collocations: [], synonyms: [], topics: [], band: null });
let count = 0;
const fresh = () => openDb(`sync-${count++}`);
const send = async (from: Db, to: Db, device = 'phone') => mergeRecords(to, device, await exportRecords(from));
async function review(db: Db, cardId: string, now: Date) {
  const previous = await db.get('progress', cardId);
  const { progress, log } = (await loadScheduler()).rate({ cardId, progress: previous, rating: 3, mode: 'meaning', now });
  await saveReview(db, progress, log);
  return { log, previous };
}
const pdf = (name = '劍橋.pdf') => new File(['%PDF-'], name);
async function finish(db: Db, paper: Paper, answer: string, id?: string) {
  const attempt = { ...startAttempt(paper.id, 'reading', 1, DAY, ['A']), finishedAt: at(50), answers: [answer] };
  if (id) attempt.id = id;
  await saveAttempt(db, attempt);
  return attempt;
}

it('單字進度和紀錄到了另一台；第二次沒有新東西', async () => {
  const [phone, mac] = [await fresh(), await fresh()];
  await phone.put('cards', card('a'));
  await review(phone, 'my-a', DAY);
  expect(await send(phone, mac)).toBe(true);
  for (const store of ['cards', 'progress', 'logs'] as const) expect(await mac.getAll(store)).toEqual(await phone.getAll(store));
  expect(await send(phone, mac)).toBe(false);
  // 兩邊一樣之後就不再來回傳
  expect(JSON.parse(await exportRecords(mac)).progress).toEqual(JSON.parse(await exportRecords(phone)).progress);
});

it('兩台都背過，進度留比較晚的，紀錄都在', async () => {
  const [phone, mac] = [await fresh(), await fresh()];
  await review(phone, 'my-a', at(5));
  await review(mac, 'my-a', DAY);
  await send(phone, mac);
  await send(mac, phone, 'mac');
  expect(await mac.getAll('progress')).toEqual(await phone.getAll('progress'));
  expect((await mac.getAll('progress'))[0]!.srs.lastReviewAt).toEqual(at(5));
  expect(await mac.count('logs')).toBe(2);
});

it('同一天兩台的時間相加，傳幾次都一樣；用備份搬過來的不重複算', async () => {
  const [phone, mac] = [await fresh(), await fresh()];
  await addStudy(phone, { reading: 600, words: 100 }, DAY);
  await addStudy(mac, { reading: 300, practice: 60 }, DAY);
  await send(phone, mac);
  await send(phone, mac);
  expect(await allDays(mac)).toEqual([{ day: '2027-01-10', reading: 900, review: 0, practice: 60, words: 100, lookups: 0 }]);
  await addStudy(phone, { reading: 60 }, DAY);
  await send(phone, mac);
  expect((await allDays(mac))[0]!.reading).toBe(960);
  // 這台自己的時間沒有被動到，傳回去才不會越滾越大
  expect((await mac.getAll('days'))[0]!.reading).toBe(300);
  const copy = await fresh();
  for (const day of await phone.getAll('days')) await copy.put('days', day);
  await send(phone, copy);
  expect((await allDays(copy))[0]!.reading).toBe(660);
});

it('評錯分按復原，另一台也會退回去', async () => {
  const [phone, mac] = [await fresh(), await fresh()];
  await review(phone, 'my-a', DAY);
  await review(phone, 'my-b', DAY);
  const { log, previous } = await review(phone, 'my-a', at(30));
  const { log: first } = { log: (await phone.getAll('logs')).find(({ cardId }) => cardId === 'my-b')! };
  await send(phone, mac);
  await undoReview(phone, log, previous);
  await undoReview(phone, first, undefined);
  await send(mac, phone, 'mac');
  expect(await phone.getAll('progress')).toEqual([previous]);
  await send(phone, mac);
  expect(await mac.getAll('progress')).toEqual([previous]);
  expect(await mac.count('logs')).toBe(1);
});

it('考題成績過去，內容不過去；匯入同一份 PDF 就接上', async () => {
  const [phone, mac] = [await fresh(), await fresh()];
  const paper = await addPaper(phone, pdf(), DAY);
  await finish(phone, paper, 'A');
  await saveAttempt(phone, startAttempt(paper.id, 'reading', 1, DAY)); // 還在寫的不傳
  await send(phone, mac);
  const [there] = await listPapers(mac);
  expect(there).toMatchObject({ title: '劍橋' });
  expect(await isAway(mac, there!.id)).toBe(true);
  expect(await listAttempts(mac, there!.id)).toHaveLength(1);
  await addPaper(mac, pdf(), DAY);
  expect(await listPapers(mac)).toHaveLength(1);
  expect(await isAway(mac, there!.id)).toBe(false);
  // 內容已經在這台了，再匯入同名的檔就是另一份
  await addPaper(mac, pdf(), DAY);
  expect(await listPapers(mac)).toHaveLength(2);
});

it('兩台各自帶進同一個網址，成績算在同一份底下；改判以比較晚的為準', async () => {
  const [phone, mac] = [await fresh(), await fresh()];
  const page = { url: 'https://example.com/test', title: 'Test 1', test: { section: 'reading' as const, parts: [], key: [] } };
  const [a, b] = [await addWeb(phone, page, DAY), await addWeb(mac, page, DAY)];
  const attempt = await finish(phone, a, 'B');
  await send(phone, mac);
  expect(await listPapers(mac)).toHaveLength(1);
  const [copy] = await listAttempts(mac, b.id);
  await new Promise((resolve) => setTimeout(resolve, 5));
  await saveAttempt(mac, { ...copy!, changed: { 0: true } });
  await send(mac, phone, 'mac');
  expect((await listAttempts(phone, a.id))[0]).toMatchObject({ id: attempt.id, changed: { 0: true } });
  expect(await send(phone, mac)).toBe(false);
});

it('刪掉的考題成績不會從另一台回來', async () => {
  const [phone, mac] = [await fresh(), await fresh()];
  const paper = await addPaper(phone, pdf(), DAY);
  await finish(phone, paper, 'A');
  await send(phone, mac);
  await removePaper(phone, paper.id);
  await send(mac, phone, 'mac');
  expect(await listPapers(phone)).toEqual([]);
  await send(phone, mac);
  expect(await listAttempts(mac, paper.id)).toEqual([]);
});

it('聽力成績過去；另一台正在重做時不會被蓋掉', async () => {
  const [phone, mac] = [await fresh(), await fresh()];
  const video = { id: 'sample-gym', title: 'Gym', lines: [{ at: 0, end: 1, text: 'Hi.' }], addedAt: DAY, line: 0, sound: true, from: 'https://example.com/a.mp3' };
  await saveVideo(phone, { ...video, quiz: { answers: ['A'], done: true, at: 5 } });
  await send(phone, mac);
  expect(await mac.get('videos', 'sample-gym')).toMatchObject({ lines: [], quiz: { answers: ['A'], done: true } });
  await saveVideo(mac, { ...video, quiz: { answers: ['B'], done: false, at: 9 } });
  expect(await send(phone, mac)).toBe(false);
  expect((await mac.get('videos', 'sample-gym'))!.quiz!.answers).toEqual(['B']);
});

it('書的內容不在同步檔裡', async () => {
  const phone = await fresh();
  await addText(phone, { title: '私人的書', author: '', chapters: [{ title: '一', blocks: [{ kind: 'text', text: 'Secret line.' }] }] }, DAY);
  expect(await exportRecords(phone)).not.toMatch(/Secret line|私人的書/);
});

it('壞掉或別種檔案不收，資料不動；比較新的版本分開說', async () => {
  const mac = await fresh();
  const good = JSON.parse(await exportRecords(await fresh()));
  for (const bad of ['', '{}', 'null', JSON.stringify({ ...good, progress: [{ cardId: 1 }] }), JSON.stringify({ ...good, quizzes: [{ id: 'sample-a', title: 'a', from: 'javascript:alert(1)', quiz: { answers: [], done: true } }] })]) await expect(mergeRecords(mac, 'x', bad)).rejects.toThrow();
  await expect(mergeRecords(mac, 'x', JSON.stringify({ ...good, version: 2 }))).rejects.toThrow(NewerError);
  expect(await mac.count('meta')).toBe(0);
});
