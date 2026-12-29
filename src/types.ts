export const TOPICS = ['教育', '環境', '科技', '健康', '社會', '經濟', '文化'] as const;
export type Topic = (typeof TOPICS)[number];

export const BANDS = [5, 6, 7, 8] as const;
export type Band = (typeof BANDS)[number];

export interface Card {
  id: string;
  word: string;
  ipa: string;
  pos: string;
  en: string;
  zh: string;
  example: string;
  exampleZh: string;
  collocations: string[];
  synonyms: string[];
  /** 內建卡用 TOPICS；匯入的卡可以有其他標籤。 */
  topics: string[];
  /** 自己加的字可能沒有程度。 */
  band: Band | null;
  /** 幫助聯想的小圖，名稱見 src/data/pics.ts。沒有就用單字去找。 */
  pic?: string;
}
