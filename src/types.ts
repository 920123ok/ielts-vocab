export const TOPICS = ['教育', '環境', '科技', '健康', '社會', '經濟', '文化'] as const;
export type Topic = (typeof TOPICS)[number];

export const BANDS = [5, 6, 7, 8] as const;
export type Band = (typeof BANDS)[number];

/** 句型卡比單字卡多的部分。這時 word 是句型、zh 是句型的意思、example 是要挖空的句子。 */
export interface Pattern {
  /** 什麼時候用、要注意的文法。 */
  use: string;
  /** 要挖空的字，照抄 example，依出現順序。 */
  blanks: string[];
  /** 句子拆解；內建的句型沒有。 */
  parts: { label: string; en: string; note: string }[];
  /** 仿寫題（中文）和參考寫法。 */
  prompt: string;
  answer: string;
  /** 自己寫的句子。 */
  mine?: string;
  /** Gemini 補的例句。 */
  more?: { en: string; zh: string }[];
}

/** Gemini 替自己加的字拆的字根。 */
export interface OwnRoot {
  form: string;
  zh: string;
  /** 接起來就是原字；拆不開時是空的。 */
  parts: { text: string; zh: string }[];
  hint: string;
  links: { word: string; zh: string }[];
}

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
  pattern?: Pattern;
  /** null 是查過了，沒有字根可拆。 */
  root?: OwnRoot | null;
  /** 從哪篇文章或哪本書加的，用來自動分類。 */
  from?: { title: string; topic?: string };
}
