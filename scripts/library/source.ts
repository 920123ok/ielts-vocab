import type { Term } from '../../src/library/types.ts';
import type { Block } from '../../src/read/epub.ts';

/** 從來源讀出來、還沒分級的文章。 */
export interface Raw {
  title: string;
  titleZh?: string;
  authors: string;
  date: string;
  url: string;
  blocks: Block[];
  glossary: Term[];
  /** 來源自己的分類，判斷主題時參考。 */
  hint?: string;
}

/** 抓一個網址；404 之類的錯誤直接丟出例外。 */
export type Get = (url: string) => Promise<Buffer>;

/** 清單上的一篇。id 在同一來源裡不重複，會變成檔名。 */
export interface Ref {
  id: string;
  url: string;
  /** 中文版的網址。 */
  zh?: string;
}

export interface Source {
  /** 由新到舊。 */
  list(get: Get): Promise<Ref[]>;
  /** 不適合收的（通訊社稿、AI 寫的、太舊）回傳 null。 */
  read(ref: Ref, get: Get): Promise<Raw | null>;
}

/** 兩份清單輪流取，不會只收到其中一種。 */
export function interleave<T>(first: readonly T[], second: readonly T[]): T[] {
  return Array.from({ length: Math.max(first.length, second.length) }, (_, index) => [first[index], second[index]]).flat().filter((item) => item !== undefined);
}
