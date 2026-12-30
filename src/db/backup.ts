import { SOURCE_INFO } from '../library/sources';
import type { Annotation } from '../read/annotate';
import type { Chapter } from '../read/epub';
import type { Line } from '../read/lines';
import type { TextInfo } from '../read/shelf';
import type { Progress, ReviewLog } from '../study/schedule';
import type { StudyDay } from '../study/stats';
import { videoId } from '../listen/transcript';
import type { Video } from '../listen/videos';
import type { Essay } from '../write/essays';
import type { Card } from '../types';
import type { Db } from './db';

/** 備份檔的格式。Gemini 金鑰和設定不在裡面。 */
const APP = 'ielts-vocab';
const VERSION = 1;

export class BackupError extends Error {
  readonly reason: 'invalid' | 'newer';
  constructor(reason: 'invalid' | 'newer') {
    super(reason);
    this.reason = reason;
  }
}

export async function exportBackup(db: Db, now: Date): Promise<string> {
  const tx = db.transaction(['cards', 'progress', 'logs', 'days', 'texts', 'chapters', 'notes', 'essays', 'videos', 'lines']);
  const [cards, progress, logs, days, texts, essays, videos, lines, chapterKeys, chapters, noteKeys, notes] = await Promise.all([
    tx.objectStore('cards').getAll(), tx.objectStore('progress').getAll(), tx.objectStore('logs').getAll(), tx.objectStore('days').getAll(), tx.objectStore('texts').getAll(), tx.objectStore('essays').getAll(), tx.objectStore('videos').getAll(), tx.objectStore('lines').getAll(),
    tx.objectStore('chapters').getAllKeys(), tx.objectStore('chapters').getAll(), tx.objectStore('notes').getAllKeys(), tx.objectStore('notes').getAll(),
  ]);
  return JSON.stringify({
    app: APP, version: VERSION, at: now, cards, progress, logs, days, texts, essays, videos, lines,
    chapters: chapterKeys.map((key, index) => [key, chapters[index]]),
    notes: noteKeys.map((key, index) => [key, notes[index]]),
  });
}

/* 備份檔可能被改過或傳壞了，存進資料庫前先檢查；壞資料存進去，之後每次開啟都會出錯。 */
export type Check = (value: unknown) => boolean;
export const text: Check = (value) => typeof value === 'string';
export const number: Check = (value) => typeof value === 'number' && Number.isFinite(value);
export const flag: Check = (value) => typeof value === 'boolean';
export const date: Check = (value) => value instanceof Date && !Number.isNaN(value.getTime());
export const oneOf = (...values: unknown[]): Check => (value) => values.includes(value);
export const list = (check: Check): Check => (value) => Array.isArray(value) && value.every(check);
export const optional = (check: Check): Check => (value) => value === undefined || check(value);
export const shape = (fields: Record<string, Check>): Check => (value) =>
  typeof value === 'object' && value !== null && Object.entries(fields).every(([key, check]) => check((value as Record<string, unknown>)[key]));
const keyed = (parts: number, content: Check): Check => (value) =>
  Array.isArray(value) && Array.isArray(value[0]) && value[0].length === parts && text(value[0][0]) && value[0].slice(1).every(number) && content(value[1]);

const part = shape({ label: text, en: text, note: text });
export const CARDS = list(shape({
  id: text, word: text, ipa: text, pos: text, en: text, zh: text, example: text, exampleZh: text,
  collocations: list(text), synonyms: list(text), topics: list(text), band: oneOf(5, 6, 7, 8, null), pic: optional(text),
  from: optional(shape({ title: text, topic: optional(text) })),
  pattern: optional(shape({ use: text, blanks: list(text), parts: list(part), prompt: text, answer: text, mine: optional(text), more: optional(list(shape({ en: text, zh: text }))) })),
  root: (value) => value === null || optional(shape({ form: text, zh: text, parts: list(shape({ text, zh: text })), hint: text, links: list(shape({ word: text, zh: text })) }))(value),
}));
export const PROGRESS = list(shape({
  cardId: text, introducedAt: date,
  srs: shape({
    state: oneOf('learning', 'review', 'relearning'), dueAt: date, lastReviewAt: date, stability: number, stabilityFast: number,
    difficulty: number, reps: number, lapses: number, scheduledDays: number, learningStep: number,
  }),
}));
export const LOGS = list(shape({ id: text, cardId: text, at: date, rating: oneOf(1, 2, 3, 4), mode: text, stateBefore: text }));
export const DAYS = list(shape({ day: text, reading: number, review: number, practice: optional(number), words: number, lookups: number }));
const BACKUP = shape({
  cards: CARDS,
  progress: PROGRESS,
  logs: LOGS,
  days: DAYS,
  texts: list(shape({
    id: text, title: text, author: text, addedAt: date, chapterTitles: list(text), place: shape({ chapter: number, block: number }), consent: flag, finished: optional(date), topic: optional(text),
    article: optional(shape({
      source: (value) => text(value) && Object.hasOwn(SOURCE_INFO, value as string), date: text, titleZh: optional(text),
      url: (value) => text(value) && /^https?:\/\//.test(value as string), glossary: list(shape({ term: text, en: text, zh: optional(text) })),
    })),
  })),
  // 舊的備份檔沒有畫線、影片和作文
  lines: optional(list(shape({ id: text, text, chapter: number, block: number, start: number, end: number, quote: text, colour: oneOf(1, 2, 3), shape: optional(oneOf('mark', 'under', 'wave')), note: text, at: date }))),
  videos: optional(list((value) => shape({
    id: text, title: text, addedAt: date, line: number, sound: optional(flag), heardTo: optional(number),
    from: optional((from) => from === 'file' || (text(from) && /^https:\/\//.test(from as string))),
    lines: list(shape({ at: number, end: (end) => end === null || number(end), text })),
  })(value) && ((value as Video).from !== undefined || videoId((value as Video).id) === (value as Video).id))),
  essays: optional(list(shape({
    id: text, task: oneOf(1, 2), prompt: text, text, startedAt: date, updatedAt: date, seconds: number,
    review: optional(shape({ at: date, scores: list(shape({ band: number, note: text })), fixes: list(shape({ from: text, to: text, why: text })), next: text })),
  }))),
  chapters: list(keyed(2, shape({ title: text, blocks: list(shape({ kind: oneOf('heading', 'text'), text, zh: optional(text) })) }))),
  notes: list(keyed(3, shape({
    units: list(shape({ start: number, end: number, zh: text, pos: text, key: flag })),
    hard: list(shape({ start: number, end: number, zh: text, parts: list(part) })),
  }))),
});

const DATES = new Set(['introducedAt', 'dueAt', 'lastReviewAt', 'at', 'addedAt', 'finished', 'startedAt', 'updatedAt']);

interface Backup {
  cards: Card[];
  progress: Progress[];
  logs: ReviewLog[];
  days: StudyDay[];
  texts: TextInfo[];
  essays?: Essay[];
  videos?: Video[];
  lines?: Line[];
  chapters: [key: [string, number], chapter: Chapter][];
  notes: [key: [string, number, number], note: Annotation][];
}

function parse(input: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(input, (key, value: unknown) => (DATES.has(key) && typeof value === 'string' ? new Date(value) : value));
  } catch {
    throw new BackupError('invalid');
  }
  const { app, version } = (data ?? {}) as { app?: unknown; version?: unknown };
  if (app !== APP) throw new BackupError('invalid');
  if (typeof version === 'number' && version > VERSION) throw new BackupError('newer');
  if (!BACKUP(data)) throw new BackupError('invalid');
  return data as Backup;
}

/** 和這台裝置的資料合併，不會刪掉任何東西；全部成功才寫入。 */
export async function importBackup(db: Db, input: string): Promise<{ cards: number; progress: number }> {
  const backup = parse(input);
  const tx = db.transaction(['cards', 'progress', 'logs', 'days', 'texts', 'chapters', 'notes', 'essays', 'videos', 'lines'], 'readwrite');
  const added = { cards: 0, progress: 0 };

  // 這台已有的卡不覆蓋，只補上還沒寫的造句
  const cards = tx.objectStore('cards');
  for (const card of backup.cards) {
    const own = await cards.get(card.id);
    if (!own) added.cards++;
    if (!own) void cards.put(card);
    else if (own.pattern && !own.pattern.mine && card.pattern?.mine) void cards.put({ ...own, pattern: { ...own.pattern, mine: card.pattern.mine } });
  }
  // 兩邊都背過的卡，留比較晚複習的進度
  const progress = tx.objectStore('progress');
  for (const item of backup.progress) {
    const own = await progress.get(item.cardId);
    if (own && own.srs.lastReviewAt >= item.srs.lastReviewAt) continue;
    added.progress++;
    void progress.put(item);
  }
  for (const log of backup.logs) void tx.objectStore('logs').put(log);
  // 同一天取大的，不相加：同一份備份還原兩次才不會多算
  const days = tx.objectStore('days');
  for (const item of backup.days) {
    const own = await days.get(item.day);
    void days.put(own ? {
      day: item.day, reading: Math.max(own.reading, item.reading), review: Math.max(own.review, item.review), practice: Math.max(own.practice ?? 0, item.practice ?? 0),
      words: Math.max(own.words, item.words), lookups: Math.max(own.lookups, item.lookups),
    } : item);
  }
  const texts = tx.objectStore('texts');
  for (const item of backup.texts) if (!(await texts.get(item.id))) void texts.put(item);
  // 兩邊都改過的作文，留比較晚改的
  const essays = tx.objectStore('essays');
  for (const item of backup.essays ?? []) {
    const own = await essays.get(item.id);
    if (!own || own.updatedAt < item.updatedAt) void essays.put(item);
  }
  const lines = tx.objectStore('lines');
  for (const item of backup.lines ?? []) {
    const own = await lines.get(item.id);
    if (!own || own.at < item.at) void lines.put(item);
  }
  const videos = tx.objectStore('videos');
  for (const item of backup.videos ?? []) if (!(await videos.get(item.id))) void videos.put({ ...item, line: Math.max(0, Math.min(item.lines.length - 1, Math.trunc(item.line))) });
  const chapters = tx.objectStore('chapters');
  for (const [key, chapter] of backup.chapters) if ((await chapters.getKey(key)) === undefined) void chapters.put(chapter, key);
  const notes = tx.objectStore('notes');
  for (const [key, note] of backup.notes) if ((await notes.getKey(key)) === undefined) void notes.put(note, key);
  await tx.done;
  return added;
}
