import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Get } from './source.ts';

/** 同一個網站兩次請求之間至少隔多久（毫秒）。Global Voices 的 robots.txt 要求 10 秒。 */
const WAIT: Record<string, number> = { 'globalvoices.org': 10_000, 'zht.globalvoices.org': 10_000 };
const DEFAULT_WAIT = 1500;
const TIMEOUT = 40_000;

/** 開發時設這個資料夾，抓過的網頁就不用再抓一次。 */
const CACHE = process.env.LIBRARY_CACHE;

const sleep = (time: number) => new Promise((resolve) => setTimeout(resolve, time));

async function download(url: string): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers: { 'user-agent': 'article-library/1.0' }, signal: AbortSignal.timeout(TIMEOUT) });
      if (response.ok) return Buffer.from(await response.arrayBuffer());
      if (response.status < 500 && response.status !== 429) throw new Error(`HTTP ${response.status}`, { cause: 'final' });
      throw new Error(`HTTP ${response.status}`);
    } catch (error) {
      if (attempt >= 3 || (error as Error).cause === 'final') throw error;
      await sleep(attempt * 5000);
    }
  }
}

/** 每個網站一次只送一個請求。 */
export function politeGet(): Get {
  const queues = new Map<string, Promise<unknown>>();
  return async (url) => {
    const file = CACHE && join(CACHE, createHash('sha1').update(url).digest('hex'));
    if (file && existsSync(file)) return readFile(file);
    const host = new URL(url).host;
    const turn = (queues.get(host) ?? Promise.resolve()).then(() => download(url));
    queues.set(host, turn.catch(() => undefined).then(() => sleep(WAIT[host] ?? DEFAULT_WAIT)));
    const body = await turn;
    if (file) {
      await mkdir(CACHE, { recursive: true });
      await writeFile(file, body);
    }
    return body;
  };
}
