import { sentences } from '../read/text.ts';
import { CEFR_LEVELS, levelOf } from './words.ts';

const WORD = /(?<![\p{L}\p{N}])\p{L}[\p{L}\p{M}]*(?:[’'‑-][\p{L}\p{M}]+)*/gu;
const UPPER = /^\p{Lu}/u;
/** 固定每 150 字算一次再平均，長文章才不會因為用過的字多而顯得比較難。 */
const WINDOW = 150;
const B1 = CEFR_LEVELS.indexOf('B1');
const B2 = CEFR_LEVELS.indexOf('B2');

const mean = (list: readonly number[]) => list.reduce((sum, value) => sum + value, 0) / (list.length || 1);

/** 影響難度的四個數字：B1 以上、B2 以上的字佔幾 %，平均句長，每句幾個逗號或分號。 */
export function features(text: string) {
  const ranks: { word: string; rank: number }[] = [];
  const lengths: number[] = [];
  let words = 0;
  let marks = 0;
  for (const sentence of sentences(text)) {
    const list = sentence.text.match(WORD) ?? [];
    if (list.length === 0) continue;
    lengths.push(list.length);
    words += list.length;
    marks += sentence.text.match(/[,;:—–]/g)?.length ?? 0;
    for (const word of list) {
      const level = levelOf(word);
      if (!level && UPPER.test(word)) continue; // 專有名詞
      ranks.push({ word: word.toLowerCase(), rank: level ? CEFR_LEVELS.indexOf(level) : CEFR_LEVELS.length });
    }
  }
  const windows = Array.from({ length: Math.max(1, Math.floor(ranks.length / WINDOW)) }, (_, index) =>
    [...new Map(ranks.slice(index * WINDOW, (index + 1) * WINDOW).map(({ word, rank }) => [word, rank])).values()]);
  const share = (from: number) => mean(windows.map((list) => 100 * mean(list.map((rank) => Number(rank >= from)))));
  return { words, b1: share(B1), b2: share(B2), length: mean(lengths), marks: marks / (lengths.length || 1) };
}

/**
 * 難度分數，0 約等於初級、1 中級、2 進階。
 * 係數和分級門檻來自 OneStopEnglish 語料（189 篇報導，老師各改寫成三級）的線性迴歸。
 * 五折交叉驗證：65.6% 分到正確的一級，97.4% 誤差在一級以內。
 */
export function difficulty(text: string): { score: number; words: number } {
  const { words, b1, b2, length, marks } = features(text);
  return { words, score: -1.5591 + 0.0338 * b1 + 0.0492 * b2 + 0.0389 * length + 0.5238 * marks };
}

/** 1 入門、2 進階、3 挑戰。 */
export type Tier = 1 | 2 | 3;
export const tierOf = (score: number): Tier => (score < 0.836 ? 1 : score < 1.27 ? 2 : 3);
