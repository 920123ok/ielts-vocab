import { WORD_TOPICS } from '../data/word-topics';
import { bases, levelOf } from '../library/words';
import type { Progress } from '../study/schedule';
import { LONG_TERM_DAYS } from '../study/stats';
import { MASTERY, type Mastery, type Pick } from './pick';
import { BANDS, TOPICS, type Band, type Card } from '../types';

/** 分類都是當場算的，不存在卡片上：以前加的卡也分得到，規則改了也不必更新資料。 */

const TABLE = new Map(TOPICS.flatMap((topic) => WORD_TOPICS[topic].split(' ').map((word) => [word, topic] as const)));

function lookUp(word: string): string | undefined {
  const known = TABLE.get(word);
  if (known) return known;
  for (const base of bases(word)) if (TABLE.has(base)) return TABLE.get(base);
  return undefined;
}

/** 卡片寫好的主題優先，再看字本身，最後看從哪篇文章來。 */
export function topicsOf(card: Card): string[] {
  if (card.topics.length > 0) return card.topics;
  if (!card.pattern) {
    for (const word of card.word.toLowerCase().split(/[\s-]+/).reverse()) {
      const topic = lookUp(word);
      if (topic) return [topic];
    }
  }
  return card.from?.topic ? [card.from.topic] : [];
}

/** 雅思官方的 CEFR 對照是大概範圍，這裡取最接近的整數。 */
const BAND: Record<string, Band> = { A1: 5, A2: 5, B1: 5, B2: 6, C1: 7, C2: 8 };
export function bandOf(card: Card): Band | null {
  if (card.band || card.pattern) return card.band;
  const level = levelOf(card.word);
  return level && (BAND[level] ?? null);
}

const HARD_LAPSES = 2;

export function masteryOf(progress: Progress | undefined, memoryDays: (progress: Progress) => number): Mastery {
  if (!progress) return 'new';
  if (memoryDays(progress) >= LONG_TERM_DAYS) return 'known';
  return progress.srs.lapses >= HARD_LAPSES ? 'hard' : 'learning';
}

const UNSORTED = '未分類';
const fromOf = (card: Card) => card.from?.title ?? (/^(seed|pattern)-/.test(card.id) ? '內建' : '其他');

type Known = ReadonlyMap<string, Progress>;
type MemoryDays = (progress: Progress) => number;

function labels(card: Card, progress: Known, memoryDays: MemoryDays) {
  const topics = topicsOf(card);
  return {
    mastery: [masteryOf(progress.get(card.id), memoryDays)] as string[],
    topic: topics.length > 0 ? topics : [UNSORTED],
    band: [String(bandOf(card) ?? UNSORTED)],
    from: [fromOf(card)],
  };
}

export function inGroup(card: Card, pick: Pick, progress: Known, memoryDays: MemoryDays): boolean {
  const own = labels(card, progress, memoryDays);
  return (Object.keys(pick) as (keyof Pick)[]).every((key) => !pick[key] || own[key].includes(pick[key]));
}

export type Groups = Record<keyof Pick, [value: string, count: number][]>;

/** 每一種分類各有幾張；沒有卡的不列。來源依張數排，其他照固定順序。 */
export function groupsIn(cards: readonly Card[], progress: Known, memoryDays: MemoryDays): Groups {
  const counts = { mastery: new Map<string, number>(), topic: new Map<string, number>(), band: new Map<string, number>(), from: new Map<string, number>() };
  for (const card of cards) {
    const own = labels(card, progress, memoryDays);
    for (const key of Object.keys(own) as (keyof Pick)[]) for (const value of own[key]) counts[key].set(value, (counts[key].get(value) ?? 0) + 1);
  }
  const ordered = (map: Map<string, number>, order: readonly string[]) => {
    const place = (value: string) => (value === UNSORTED ? Infinity : order.includes(value) ? order.indexOf(value) : order.length);
    return [...map].sort(([a], [b]) => (place(a) === place(b) ? 0 : place(a) - place(b)));
  };
  return {
    mastery: ordered(counts.mastery, Object.keys(MASTERY)),
    topic: ordered(counts.topic, TOPICS),
    band: ordered(counts.band, BANDS.map(String)),
    from: [...counts.from].sort((a, b) => b[1] - a[1]),
  };
}
