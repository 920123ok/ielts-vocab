import type { Db } from '../db/db';

/** 畫線的顏色，數字對應 CSS 的 --line-1 到 --line-3。 */
export const COLOURS = [[1, '黃色'], [2, '綠色'], [3, '粉紅色']] as const;
export type Colour = (typeof COLOURS)[number][0];

export const SHAPES = [['mark', '螢光筆'], ['under', '底線'], ['wave', '波浪線']] as const;
export type Shape = (typeof SHAPES)[number][0];

/** 文章裡畫的一條線，可以附筆記。 */
export interface Line {
  id: string;
  /** 哪一篇文章或哪一本書。 */
  text: string;
  chapter: number;
  block: number;
  start: number;
  end: number;
  quote: string;
  colour: Colour;
  /** 沒寫就是螢光筆。 */
  shape?: Shape;
  note: string;
  /** 最後改動的時間，合併備份時留比較新的。 */
  at: Date;
}

/** 畫上一條新的線。和舊的線重疊就併成一條，筆記都留著；gone 是被併掉的。 */
export function lay(lines: readonly Line[], next: Line, blockText: string): { line: Line; gone: string[] } {
  const picked = blockText.slice(next.start, next.end);
  let start = next.start + (picked.length - picked.trimStart().length);
  let end = start + picked.trim().length;
  // 用滑鼠拖曳常常只選到半個字
  const head = /[\p{L}\p{N}’'-]*$/u.exec(blockText.slice(0, start))![0];
  const tail = /^[\p{L}\p{N}’'-]*/u.exec(blockText.slice(end))![0];
  if (start < end) {
    if (/^[\p{L}\p{N}]/u.test(blockText.slice(start))) start -= head.replace(/^[’'-]+/, '').length;
    if (/[\p{L}\p{N}]$/u.test(blockText.slice(0, end))) end += tail.replace(/[’'-]+$/, '').length;
  }
  const over = lines.filter((line) => line.chapter === next.chapter && line.block === next.block && line.start < end && start < line.end);
  start = Math.min(start, ...over.map((line) => line.start));
  end = Math.max(end, ...over.map((line) => line.end));
  const note = [...over.map((line) => line.note), next.note].filter(Boolean).join('\n');
  return { line: { ...next, start, end, note, quote: blockText.slice(start, end) }, gone: over.map((line) => line.id) };
}

export const inOrder = (a: Line, b: Line): number => a.chapter - b.chapter || a.block - b.block || a.start - b.start;

export const getLines = async (db: Db, text: string): Promise<Line[]> => (await db.getAllFromIndex('lines', 'text', text)).sort(inOrder);

/** 馬上 commit，寫完筆記立刻關掉 app 也不會遺失。 */
export async function saveLines(db: Db, lines: readonly Line[], gone: readonly string[]): Promise<void> {
  const tx = db.transaction('lines', 'readwrite');
  for (const id of gone) void tx.store.delete(id);
  for (const line of lines) void tx.store.put(line);
  tx.commit();
  await tx.done;
}

export const deleteLine = (db: Db, id: string): Promise<void> => saveLines(db, [], [id]);

export const notesText = (title: string, lines: readonly Line[]): string =>
  [title, ...lines.map((line) => line.quote + (line.note && `\n筆記：${line.note}`))].join('\n\n');
