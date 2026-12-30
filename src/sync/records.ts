import { CARDS, date, DAYS, flag, list, LOGS, number, oneOf, optional, PROGRESS, shape, text, type Check } from '../db/backup';
import { goneKey, goneRange, undoneKey, type Db } from '../db/db';
import type { Attempt, Paper } from '../exam/papers';
import type { QuizAnswers } from '../listen/quiz';
import type { Progress, ReviewLog } from '../study/schedule';
import type { StudyDay } from '../study/stats';
import type { Card } from '../types';

/**
 * 一台裝置的學習紀錄。每台只寫自己的檔、讀別台的檔，所以兩台同時傳也不會互相蓋掉。
 * 書、文章、作文、PDF、錄音和設定都不在裡面。
 */
const APP = 'ielts-vocab-records';
const VERSION = 1;

interface Quizzed {
  id: string;
  title: string;
  from?: string | undefined;
  quiz: QuizAnswers;
}
interface Records {
  app: string;
  version: number;
  cards: Card[];
  progress: Progress[];
  logs: ReviewLog[];
  /** 只有這台自己的時間，統計時各台相加。 */
  days: StudyDay[];
  attempts: { attempt: Attempt; paper: Pick<Paper, 'id' | 'title' | 'web' | 'from'> }[];
  quizzes: Quizzed[];
  gone: string[];
}

export class NewerError extends Error {}

/** 別台裝置每天的時間。 */
const OTHERS = 'sync-days';
type Others = Record<string, StudyDay[]>;

export async function exportRecords(db: Db): Promise<string> {
  const tx = db.transaction(['cards', 'progress', 'logs', 'days', 'attempts', 'papers', 'videos', 'meta']);
  const [cards, progress, logs, days, attempts, papers, videos, gone] = await Promise.all([
    tx.objectStore('cards').getAll(), tx.objectStore('progress').getAll(), tx.objectStore('logs').getAll(), tx.objectStore('days').getAll(),
    tx.objectStore('attempts').getAll(), tx.objectStore('papers').getAll(), tx.objectStore('videos').getAll(), tx.objectStore('meta').getAllKeys(goneRange()),
  ]);
  const byId = new Map(papers.map((paper) => [paper.id, paper]));
  const records: Records = {
    app: APP, version: VERSION, cards, progress, logs, days,
    attempts: attempts.flatMap((attempt) => {
      const paper = byId.get(attempt.paperId);
      return paper && attempt.finishedAt ? { attempt, paper: { id: paper.id, title: paper.title, ...(paper.web && { web: paper.web }), ...(paper.from && { from: paper.from }) } } : [];
    }),
    quizzes: videos.flatMap(({ id, title, from, quiz }) => (quiz?.done ? { id, title, from, quiz } : [])),
    gone: gone.map((key) => key.slice(goneKey('').length)),
  };
  return JSON.stringify(records);
}

const link: Check = (value) => text(value) && /^https?:\/\//.test(value as string);
const answers: Check = (value) => list(text)(value) && (value as string[]).length <= 200;
const RECORDS = shape({
  cards: CARDS, progress: PROGRESS, logs: LOGS, days: DAYS, gone: list(text),
  attempts: list(shape({
    paper: shape({ id: text, title: text, web: optional(link), from: optional(link) }),
    attempt: shape({
      id: text, paperId: text, section: oneOf('listening', 'reading'), page: number, startedAt: date, endsAt: date, finishedAt: date, savedAt: optional(date),
      answers, key: answers, flags: optional(list(number)), changed: (value) => typeof value === 'object' && value !== null && Object.values(value).every(flag),
    }),
  })),
  quizzes: list(shape({ id: (value) => text(value) && (value as string).startsWith('sample-'), title: text, from: optional(link), quiz: shape({ answers, done: flag, at: optional(number) }) })),
});
const DATES = new Set(['introducedAt', 'dueAt', 'lastReviewAt', 'at', 'startedAt', 'endsAt', 'finishedAt', 'savedAt']);

function parse(input: string): Records {
  const data = JSON.parse(input, (key, value: unknown) => (DATES.has(key) && typeof value === 'string' ? new Date(value) : value)) as Records;
  if (data?.app === APP && data.version > VERSION) throw new NewerError();
  if (data?.app !== APP || !RECORDS(data)) throw new Error('同步檔的內容不對');
  return data;
}

const touched = ({ savedAt, finishedAt }: Attempt) => (savedAt ?? finishedAt)?.getTime() ?? 0;

/** 把另一台的紀錄併進來，全部成功才寫入。回傳這台有沒有變動。 */
export async function mergeRecords(db: Db, device: string, input: string): Promise<boolean> {
  const theirs = parse(input);
  const tx = db.transaction(['cards', 'progress', 'logs', 'papers', 'attempts', 'videos', 'meta'], 'readwrite');
  let changed = false;
  const [cards, progress, logs, papers, attempts, videos, meta] = (['cards', 'progress', 'logs', 'papers', 'attempts', 'videos', 'meta'] as const).map((name) => tx.objectStore(name)) as never as [
    ReturnType<typeof tx.objectStore<'cards'>>, ReturnType<typeof tx.objectStore<'progress'>>, ReturnType<typeof tx.objectStore<'logs'>>, ReturnType<typeof tx.objectStore<'papers'>>,
    ReturnType<typeof tx.objectStore<'attempts'>>, ReturnType<typeof tx.objectStore<'videos'>>, ReturnType<typeof tx.objectStore<'meta'>>];

  // 先處理刪掉和復原的
  const gone = new Set((await meta.getAllKeys(goneRange())).map((key) => key.slice(goneKey('').length)));
  for (const what of theirs.gone) {
    if (gone.has(what)) continue;
    gone.add(what);
    changed = true;
    void meta.put(true, goneKey(what));
    if (what.startsWith('logs/')) void logs.delete(what.slice(5));
    if (what.startsWith('attempts/')) void attempts.delete(what.slice(9));
    if (what.startsWith('progress/')) {
      const cardId = what.slice(9, what.lastIndexOf('@'));
      const own = await progress.get(cardId);
      if (own && undoneKey(cardId, own.srs.lastReviewAt) === what) void progress.delete(cardId);
    }
  }

  for (const card of theirs.cards) {
    const own = await cards.get(card.id);
    if (own && (own.pattern?.mine || !card.pattern?.mine)) continue;
    changed = true;
    void cards.put(own?.pattern ? { ...own, pattern: { ...own.pattern, mine: card.pattern!.mine! } } : card);
  }
  for (const item of theirs.progress) {
    if (gone.has(undoneKey(item.cardId, item.srs.lastReviewAt))) continue;
    const own = await progress.get(item.cardId);
    if (own && own.srs.lastReviewAt >= item.srs.lastReviewAt) continue;
    changed = true;
    void progress.put(item);
  }
  const known = new Set(await logs.getAllKeys());
  for (const log of theirs.logs) {
    if (known.has(log.id) || gone.has(`logs/${log.id}`)) continue;
    changed = true;
    void logs.put(log);
  }

  const shelf = await papers.getAll();
  for (const { attempt, paper } of theirs.attempts) {
    if (gone.has(`attempts/${attempt.id}`)) continue;
    const own = await attempts.get(attempt.id);
    if (own && touched(own) >= touched(attempt)) continue;
    changed = true;
    // 同一份考題在兩台各有一個代號，照網址認；PDF 的內容不傳，先放一個只有名字的
    let home = shelf.find(({ id, web, from }) => id === paper.id || (paper.web && web === paper.web) || (paper.from && from === paper.from));
    if (!home) {
      home = { ...paper, addedAt: attempt.startedAt, page: 1, ...(paper.from && { section: attempt.section, key: attempt.key }) };
      shelf.push(home);
      void papers.put(home);
    }
    void attempts.put({ ...attempt, paperId: home.id });
  }
  for (const { id, title, from, quiz } of theirs.quizzes) {
    const own = await videos.get(id);
    if (own?.quiz && (own.quiz.at ?? 0) >= (quiz.at ?? 0)) continue;
    changed = true;
    void videos.put(own ? { ...own, quiz } : { id, title, lines: [], addedAt: new Date(quiz.at ?? 0), line: 0, sound: true, quiz, ...(from && { from }) });
  }

  const others = ((await meta.get(OTHERS)) ?? {}) as Others;
  if (JSON.stringify(others[device]) !== JSON.stringify(theirs.days)) {
    changed = true;
    void meta.put({ ...others, [device]: theirs.days }, OTHERS);
  }
  await tx.done;
  return changed;
}

const FIELDS = ['reading', 'review', 'practice', 'words', 'lookups'] as const;
/** 所有裝置加起來，每天學了多少。 */
export async function allDays(db: Db): Promise<StudyDay[]> {
  const own = await db.getAll('days');
  const others = ((await db.get('meta', OTHERS)) ?? {}) as Others;
  const sum = new Map(own.map((day) => [day.day, day]));
  const mine = new Map(sum);
  for (const day of Object.values(others).flat()) {
    const same = mine.get(day.day);
    // 一模一樣的是以前用備份檔搬過來的，不重複算
    if (same && FIELDS.every((field) => (same[field] ?? 0) === (day[field] ?? 0))) continue;
    const old = sum.get(day.day);
    sum.set(day.day, old ? { day: day.day, reading: old.reading + day.reading, review: old.review + day.review, practice: (old.practice ?? 0) + (day.practice ?? 0), words: old.words + day.words, lookups: old.lookups + day.lookups } : day);
  }
  return [...sum.values()].sort((a, b) => a.day.localeCompare(b.day));
}
