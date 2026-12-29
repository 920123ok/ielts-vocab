import type { LibraryArticle, LibraryEntry, SourceId } from '../../src/library/types.ts';
import { grade, Rejected } from './grade.ts';
import type { Get, Source } from './source.ts';

interface Options {
  /** 這次最多收幾篇。 */
  quota: number;
  /** 文章庫已經有的，加上以前退過的。 */
  known: ReadonlySet<string>;
  /** 已經有的標題，寫成「來源 標題」；同一篇換了網址就不會重複收。 */
  titles: ReadonlySet<string>;
  get: Get;
  today: string;
}

export interface Collected {
  articles: LibraryArticle[];
  /** 退稿原因，下次不用再抓。 */
  skipped: Record<string, string>;
  errors: string[];
}

export async function collect(id: SourceId, source: Source, { quota, known, titles, get, today }: Options): Promise<Collected> {
  const result: Collected = { articles: [], skipped: {}, errors: [] };
  const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
  let refs;
  try {
    refs = await source.list(get);
  } catch (error) {
    result.errors.push(`清單: ${message(error)}`);
    return result;
  }
  const seen = new Set(titles);
  let left = quota * 12;
  for (const ref of refs) {
    if (result.articles.length >= quota || left <= 0) break;
    if (known.has(ref.id)) continue;
    left--;
    try {
      const raw = await source.read(ref, get);
      if (!raw) throw new Rejected('不適合');
      const article = grade(id, ref.id, raw, today);
      if (seen.has(`${id} ${article.title}`)) throw new Rejected('重複');
      seen.add(`${id} ${article.title}`);
      result.articles.push(article);
    } catch (error) {
      if (error instanceof Rejected) result.skipped[ref.id] = error.message;
      else result.errors.push(`${ref.id}: ${message(error)}`);
    }
  }
  return result;
}

/** 新的加進清單，最近放進來的排前面；超過上限的從最早放的開始拿掉。 */
export function mergeIndex(old: readonly LibraryEntry[], fresh: readonly LibraryEntry[], limit: number): { articles: LibraryEntry[]; removed: string[] } {
  const all = [...fresh, ...old].sort((a, b) => b.added.localeCompare(a.added) || b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  return { articles: all.slice(0, limit), removed: all.slice(limit).map(({ id }) => id) };
}
