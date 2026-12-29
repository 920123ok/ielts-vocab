import type { Block } from '../read/epub.ts';
import type { Topic } from '../types.ts';
import type { Tier } from './difficulty.ts';

export type SourceId = 'voa' | 'sjk' | 'fym' | 'gv' | 'horizon' | 'scidev' | 'elife';

/** 作者替難字寫的解釋。 */
export interface Term {
  term: string;
  en: string;
  zh?: string;
}

/** 書架上的一筆，全部存在 index.json。 */
export interface LibraryEntry {
  id: string;
  source: SourceId;
  title: string;
  titleZh?: string;
  /** 原文刊登日期，2026-12-23。 */
  date: string;
  /** 哪一天放進文章庫。 */
  added: string;
  topic: Topic;
  /** 列表上的小圖，名稱見 src/data/pics.ts。 */
  pic: string;
  tier: Tier;
  /** 難度分數，同一級裡用來排序。 */
  score: number;
  words: number;
  /** 有人翻譯好的中文。 */
  zh?: true;
}

export interface LibraryArticle extends LibraryEntry {
  authors: string;
  url: string;
  blocks: Block[];
  glossary: Term[];
}

export interface LibraryIndex {
  updated: string;
  articles: LibraryEntry[];
}
