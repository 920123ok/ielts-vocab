import type { Db } from '../db/db';
import { createStore } from '../lib/store';
import { newEssay, saveEssay } from '../write/essays';
import { ImportError, type ImportFailure } from './epub';
import { readAsText, readFile, readPictures, type Pages } from './open-file';
import { addText } from './shelf';

/** book 直接進書架；photos 和 prompt 先給人看過；essay 存成一篇作文；draft 是還沒貼完的文章。 */
export type ImportKind = 'book' | 'photos' | 'prompt' | 'essay' | 'draft';
export interface ImportJob {
  id: string;
  kind: ImportKind;
  name: string;
  files: File[];
  /** 認完的頁，關掉 app 再開就從下一頁接著做。 */
  pages: Record<number, string[]>;
  total: number;
  text: string;
  status: 'working' | 'ready' | 'failed';
  failure?: ImportFailure | 'stuck' | 'storage';
  /** 開始過幾次。每次都沒做完的檔案不再自動重試，免得 app 一開就當掉。 */
  tries: number;
  task: 1 | 2;
  prompt: string;
}
const TRIES = 3;

const store = createStore<readonly ImportJob[]>([]);
export const useImports = store.use;
export const importJobs = store.get;
const running = new Map<string, Promise<ImportJob | undefined>>();

/** 整筆直接寫並立刻 commit，做到一半關掉也留得住。 */
async function keep(db: Db, job: ImportJob): Promise<void> {
  const others = store.get().filter(({ id }) => id !== job.id);
  store.set([...others, job]);
  const tx = db.transaction('imports', 'readwrite');
  void tx.store.put(job);
  tx.commit();
  await tx.done;
}
/** 正在刪的，背景工作不能再寫回來。 */
const dropping = new Set<string>();
/** 真的刪掉了畫面才消失，馬上重開也不會再冒出來。 */
export async function dropImport(db: Db, id: string): Promise<void> {
  dropping.add(id);
  try {
    const tx = db.transaction('imports', 'readwrite');
    void tx.store.delete(id);
    tx.commit();
    await tx.done;
    store.set(store.get().filter((job) => job.id !== id));
  } finally {
    dropping.delete(id);
  }
}
export const editImport = (db: Db, job: ImportJob, text: string) => keep(db, { ...job, text });

const blank = (kind: ImportKind, id: string = crypto.randomUUID()): ImportJob => ({ id, kind, name: '', files: [], pages: {}, total: 0, text: '', status: 'working', tries: 0, task: 2, prompt: '' });
export const emptyDraft = (): ImportJob => ({ ...blank('draft', 'draft'), status: 'ready' });

class Cancelled extends Error {}

async function work(db: Db, id: string): Promise<ImportJob | undefined> {
  let job = await db.get('imports', id);
  if (!job || job.status !== 'working') return job;
  const alive = () => !dropping.has(id) && store.get().some((one) => one.id === id);
  if (!alive()) return undefined;
  const save = async (change: Partial<ImportJob>) => {
    if (!alive()) throw new Cancelled();
    job = { ...job!, ...change };
    await keep(db, job);
  };
  const pages: Pages = {
    get: (index) => job!.pages[index],
    put: (index, texts) => save({ pages: { ...job!.pages, [index]: texts } }),
    total: (total) => save({ total }),
  };
  // 認字要好幾秒，手機螢幕關掉就會停
  let awake: WakeLockSentinel | null | undefined;
  const stay = async () => {
    // 切到別的 app 會自動放掉，回來要再拿一次
    if (document.visibilityState === 'visible') awake = await navigator.wakeLock?.request('screen').catch(() => null);
  };
  await stay();
  document.addEventListener('visibilitychange', stay);
  try {
    if (job.tries >= TRIES) await save({ status: 'failed', failure: 'stuck' });
    else {
      await save({ tries: job.tries + 1 });
      const { kind, files, task, prompt } = job;
      if (kind === 'book') {
        const book = await readFile(files[0]!, pages);
        if (!alive()) return undefined;
        await addText(db, book, new Date(), id);
        await dropImport(db, id);
      } else if (kind === 'essay') {
        const text = await readAsText(files, pages);
        if (!alive()) return undefined;
        await saveEssay(db, { ...newEssay(task, prompt, new Date(), text), id });
        await dropImport(db, id);
      } else await save({ text: kind === 'photos' ? await readPictures(files, pages) : await readAsText(files, pages), status: 'ready', files: [], pages: {} });
    }
  } catch (error) {
    if (error instanceof Cancelled || !alive()) return undefined;
    if (!(error instanceof ImportError)) console.error(error);
    await save({ status: 'failed', failure: error instanceof ImportError ? error.reason : 'storage' }).catch(console.error);
  } finally {
    document.removeEventListener('visibilitychange', stay);
    void awake?.release();
  }
  return job;
}

let queue: Promise<unknown> = Promise.resolve();
/** 一次做一件。兩個視窗同時開著時，用鎖避免重複做。 */
function run(db: Db, id: string): Promise<ImportJob | undefined> {
  const going = running.get(id);
  if (going) return going;
  const task = () => ('locks' in navigator ? navigator.locks.request('imports', () => work(db, id)) : work(db, id));
  const job = queue.then(task, task).finally(() => running.delete(id));
  queue = job.catch(() => {});
  running.set(id, job);
  return job;
}

/** 開始匯入。離開畫面也會繼續做；做完回傳結果，取消就是 undefined。 */
export async function startImport(db: Db, kind: ImportKind, files: File[], more: Partial<Pick<ImportJob, 'task' | 'prompt'>> = {}): Promise<ImportJob | undefined> {
  const job = { ...blank(kind), ...more, files, name: files.length > 1 ? `${files.length} 個檔案` : files[0]!.name };
  await keep(db, job);
  return run(db, job.id);
}
export async function retryImport(db: Db, job: ImportJob): Promise<ImportJob | undefined> {
  const { failure: _, ...rest } = job;
  await keep(db, { ...rest, status: 'working', tries: 0 });
  return run(db, job.id);
}
/** 打開 app 時接著做上次沒做完的。 */
export async function resumeImports(db: Db): Promise<void> {
  const known = new Set(store.get().map(({ id }) => id));
  const saved = (await db.getAll('imports')).filter(({ id }) => !known.has(id));
  if (saved.length) store.set([...store.get(), ...saved]);
  for (const job of saved) if (job.status === 'working') void run(db, job.id).catch(console.error);
}
