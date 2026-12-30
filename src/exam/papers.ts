import { goneKey, type Db } from '../db/db';
import { QUESTIONS, SECTIONS, type Section } from './answers';
import type { WebTest } from './web';

/** 匯入的題本。 */
export interface Paper {
  id: string;
  title: string;
  addedAt: Date;
  /** 上次看到第幾頁，從 1 算。 */
  page: number;
  /** 並排時右邊看到第幾頁。 */
  second?: number;
  /** 螢光筆：第幾頁畫了哪些線，座標是頁寬的千分之幾。 */
  ink?: Record<number, string[]>;
  /** 從網站帶進來的，記原本的網址。 */
  web?: string;
  /** 官方考題的網址。 */
  from?: string;
  /** 已經知道考哪一科、解答是什麼的題本。 */
  section?: Section;
  key?: string[];
}
export interface PaperFile {
  id: string;
  paperId: string;
  kind: 'pdf' | 'audio' | 'web';
  name: string;
  data: Blob;
}
/** 一次作答。 */
export interface Attempt {
  id: string;
  paperId: string;
  section: Section;
  /** 從第幾頁開始寫。 */
  page: number;
  startedAt: Date;
  /** 關掉 app 時間照走，和真的考試一樣。 */
  endsAt: Date;
  finishedAt?: Date;
  answers: string[];
  key: string[];
  /** 自己改判對錯的題目，題號從 0 算。 */
  changed: Record<number, boolean>;
  /** 標記要回頭看的題目，題號從 0 算。 */
  flags?: number[];
  /** 最後一次改動，兩台都改過時留比較晚的。 */
  savedAt?: Date;
}

/** 只有成績、檔案在另一台裝置的題本。 */
export const isAway = async (db: Db, paperId: string): Promise<boolean> => (await db.getKey('files', paperId)) === undefined;

/** 另一台做過同一份時，接在它的成績後面。 */
export async function addPaper(db: Db, pdf: File, now: Date, more: Partial<Paper> = {}): Promise<Paper> {
  const title = pdf.name.replace(/\.pdf$/i, '');
  let paper: Paper = { id: crypto.randomUUID(), title, addedAt: now, page: 1, ...more };
  for (const old of await db.getAll('papers')) if ((more.from ? old.from === more.from : old.title === title) && (await isAway(db, old.id))) paper = { ...old, ...more };
  const tx = db.transaction(['papers', 'files'], 'readwrite');
  void tx.objectStore('papers').put(paper);
  void tx.objectStore('files').put({ id: paper.id, paperId: paper.id, kind: 'pdf', name: pdf.name, data: pdf });
  await tx.done;
  return paper;
}

/** 同一個網址再帶一次就更新內容，作答紀錄留著。 */
export async function addWeb(db: Db, { url, title, test }: { url: string; title: string; test: WebTest }, now: Date): Promise<Paper> {
  const old = (await db.getAll('papers')).find(({ web }) => web === url);
  const paper: Paper = old ?? { id: crypto.randomUUID(), title, addedAt: now, page: 1, web: url };
  const tx = db.transaction(['papers', 'files'], 'readwrite');
  void tx.objectStore('papers').put(paper);
  void tx.objectStore('files').put({ id: paper.id, paperId: paper.id, kind: 'web', name: title, data: new Blob([JSON.stringify(test)]) });
  await tx.done;
  return paper;
}
export const getWeb = async (db: Db, paperId: string): Promise<WebTest> => JSON.parse(await (await db.get('files', paperId))!.data.text()) as WebTest;

export async function addAudio(db: Db, paperId: string, files: readonly File[]): Promise<void> {
  const tx = db.transaction('files', 'readwrite');
  for (const file of files) void tx.store.put({ id: `${paperId}/${file.name}`, paperId, kind: 'audio', name: file.name, data: file });
  await tx.done;
}

export const listPapers = async (db: Db): Promise<Paper[]> => (await db.getAll('papers')).sort((a, b) => b.addedAt.getTime() - a.addedAt.getTime());
export const getPdf = async (db: Db, paperId: string): Promise<Blob | undefined> => (await db.get('files', paperId))?.data;
export const getAudio = async (db: Db, paperId: string): Promise<PaperFile[]> =>
  (await db.getAllFromIndex('files', 'paper', paperId)).filter(({ kind }) => kind === 'audio').sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
export const listAttempts = async (db: Db, paperId: string): Promise<Attempt[]> =>
  (await db.getAllFromIndex('attempts', 'paper', paperId)).sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());

/** 整份直接寫，不先讀：剛畫完就關掉 app 也寫得進去。 */
export async function savePaper(db: Db, paper: Paper): Promise<void> {
  const tx = db.transaction('papers', 'readwrite');
  void tx.store.put(paper);
  tx.commit();
  await tx.done;
}

export function startAttempt(paperId: string, section: Section, page: number, now: Date, key?: string[]): Attempt {
  const blank = Array.from({ length: QUESTIONS }, () => '');
  return {
    id: crypto.randomUUID(), paperId, section, page, startedAt: now, endsAt: new Date(now.getTime() + SECTIONS[section].minutes * 60_000),
    answers: blank, key: key ?? blank, changed: {},
  };
}
/** 馬上 commit，存到一半關掉 app 也寫得進去。 */
export async function saveAttempt(db: Db, attempt: Attempt): Promise<void> {
  const tx = db.transaction('attempts', 'readwrite');
  void tx.store.put({ ...attempt, savedAt: new Date() });
  tx.commit();
  await tx.done;
}

export async function removePaper(db: Db, id: string): Promise<void> {
  const tx = db.transaction(['papers', 'files', 'attempts', 'meta'], 'readwrite');
  void tx.objectStore('papers').delete(id);
  for (const store of ['files', 'attempts'] as const) for (const key of await tx.objectStore(store).index('paper').getAllKeys(id)) {
    void tx.objectStore(store).delete(key);
    if (store === 'attempts') void tx.objectStore('meta').put(true, goneKey(`attempts/${key}`));
  }
  await tx.done;
}
