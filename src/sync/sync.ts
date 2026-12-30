import { currentDb, reload } from '../db/library';
import type { Db } from '../db/db';
import { createStore } from '../lib/store';
import { DriveError, listFiles, readFile, whoAmI, writeFile } from './drive';
import { clientId, dropToken, getToken, signIn, type Back } from './google';
import { exportRecords, mergeRecords, NewerError } from './records';

export interface SyncState {
  on: boolean;
  busy: boolean;
  /** 上次同步完成的時間。 */
  at: number;
  problem: '' | 'login' | 'refused' | 'api' | 'newer' | 'failed';
  /** 併進別台的紀錄就加一，統計和題本要重讀。 */
  version: number;
}
interface Saved {
  on: boolean;
  at: number;
  /** 這台裝置的代號。 */
  device: string;
  /** 登入的帳號，只存在這台，續登入時交給 Google。 */
  hint: string;
}

const KEY = 'sync';
function read(): Saved {
  try {
    return { on: false, at: 0, device: '', hint: '', ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>) };
  } catch {
    return { on: false, at: 0, device: '', hint: '' };
  }
}
function keep(more: Partial<Saved>): Saved {
  const next = { ...read(), ...more };
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

const store = createStore<SyncState>({ on: read().on, at: read().at, busy: false, problem: '', version: 0 });
const set = (more: Partial<SyncState>) => store.set({ ...store.get(), ...more });
export const useSync = store.use;
export const canSync = () => clientId() !== '';

export function login(): void {
  signIn(read().hint);
}
export function turnOff(): void {
  keep({ on: false });
  dropToken();
  set({ on: false, problem: '' });
}
/** 從 Google 登入回來。 */
export function signedIn(back: Back): void {
  if (back === 'in') {
    keep({ on: true, device: read().device || crypto.randomUUID() });
    set({ on: true, problem: '' });
  } else if (back === 'refused') set({ problem: 'refused' });
}

const PREFIX = 'records-';
const hash = async (content: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(content)))].map((byte) => byte.toString(16).padStart(2, '0')).join('');

/** 先併別台的，再把這台的傳上去。沒變的檔不重抓、不重傳。回傳這台有沒有變動。 */
async function exchange(db: Db, token: string, device: string): Promise<{ changed: boolean; newer: boolean }> {
  const files = (await listFiles(token)).filter(({ name }) => name.startsWith(PREFIX));
  const mine = files.find(({ name }) => name === PREFIX + device);
  const seen = ((await db.get('meta', 'sync-seen')) ?? {}) as Record<string, string>;
  let changed = false;
  let newer = false;
  for (const file of files) {
    // 剛建好、內容還沒傳完的檔沒有大小，下次再看
    if (file === mine || (file.md5Checksum && seen[file.id] === file.md5Checksum)) continue;
    try {
      changed = (await mergeRecords(db, file.name.slice(PREFIX.length), await readFile(token, file.id))) || changed;
      if (file.md5Checksum) seen[file.id] = file.md5Checksum;
    } catch (error) {
      if (error instanceof DriveError) throw error;
      // 一個檔壞了，不擋其他台
      if (error instanceof NewerError) newer = true;
      else console.error('這份同步檔讀不出來', error);
    }
  }
  await db.put('meta', seen, 'sync-seen');
  const content = await exportRecords(db);
  const now = await hash(content);
  if (!mine || (await db.get('meta', 'sync-sent')) !== now) {
    await writeFile(token, PREFIX + device, content, mine?.id);
    await db.put('meta', now, 'sync-sent');
  }
  return { changed, newer };
}

let last = 0;
/** 剛同步過就不再跑；force 是使用者自己按的。 */
export async function syncNow(force = false): Promise<void> {
  const db = currentDb();
  const { on, device, hint } = read();
  if (!on || !db || !canSync() || store.get().busy || !navigator.onLine || (!force && Date.now() - last < 60_000)) return;
  last = Date.now();
  set({ busy: true });
  let problem: SyncState['problem'] = '';
  try {
    const token = await getToken(hint);
    if (!token) problem = 'login';
    else {
      if (!hint) keep({ hint: await whoAmI(token) });
      const { changed, newer } = await exchange(db, token, device);
      if (newer) problem = 'newer';
      if (changed) {
        await reload();
        set({ version: store.get().version + 1 });
      }
      set({ at: keep({ at: Date.now() }).at });
    }
  } catch (error) {
    console.error(error);
    problem = 'failed';
    if (error instanceof DriveError && error.closed) problem = 'api';
    if (error instanceof DriveError && error.status === 401) {
      dropToken();
      problem = 'login';
    }
  } finally {
    set({ busy: false, problem });
  }
}

/** 打開、回到 app、換頁、離開時各同步一次。 */
export function watch(): () => void {
  const go = () => void syncNow();
  // 離開時把剛做完的傳上去
  const leave = () => void syncNow(document.hidden);
  go();
  window.addEventListener('hashchange', go);
  window.addEventListener('online', go);
  document.addEventListener('visibilitychange', leave);
  return () => {
    window.removeEventListener('hashchange', go);
    window.removeEventListener('online', go);
    document.removeEventListener('visibilitychange', leave);
  };
}
