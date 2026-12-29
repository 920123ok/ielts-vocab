import { describe, expect, it } from 'vitest';
import { buildQueue } from '../src/study/queue';
import type { Progress } from '../src/study/schedule';
import type { Band, Card } from '../src/types';

const NOW = new Date(2027, 0, 10, 9);
const at = (day: number, hour = 9, minute = 0) => new Date(2027, 0, day, hour, minute);

const card = (word: string, band: Band = 6, synonyms: string[] = []): Card => ({
  id: word, word, ipa: '', pos: 'n.', en: '', zh: '', example: '', exampleZh: '', collocations: [], synonyms, topics: [], band,
});
const seen = (word: string, state: Progress['srs']['state'], dueAt: Date, introducedAt = at(1)): Progress => ({
  cardId: word,
  introducedAt,
  srs: { state, dueAt, lastReviewAt: introducedAt, stability: 1, stabilityFast: 1, difficulty: 5, reps: 1, lapses: 0, scheduledDays: 1, learningStep: 0 },
});
const queue = (cards: Card[], progress: Progress[] = [], newLimit = 20, now = NOW) =>
  buildQueue({ cards, progress: new Map(progress.map((p) => [p.cardId, p])), newLimit, now });
const words = (...args: Parameters<typeof queue>) => queue(...args).cards.map((c) => c.word);

describe('新卡', () => {
  it('不超過每日上限', () => {
    const cards = Array.from({ length: 30 }, (_, i) => card(`w${String(i).padStart(2, '0')}`));
    expect(queue(cards)).toMatchObject({ fresh: 20, reviews: 0 });
    expect(queue(cards, [], 0).cards).toEqual([]);
  });
  it('今天學過的新卡佔用上限，昨天的不算', () => {
    const cards = ['a', 'b', 'c', 'd', 'e'].map((w) => card(w));
    expect(words(cards, [seen('a', 'review', at(20), at(10, 5)), seen('b', 'review', at(20), at(10, 3))], 2)).toEqual(['c']);
  });
  it('還有沒學的新卡時，下一次就是明天', () => {
    expect(queue([card('a'), card('b')], [], 1).nextDueAt).toEqual(at(11, 4));
    expect(queue([card('a'), card('b')], [], 0).nextDueAt).toBeNull();
  });
  it('程度低的先學', () => expect(words([card('hard', 8), card('easy', 5), card('mid', 7)])).toEqual(['easy', 'mid', 'hard']));
  it('沒有標程度的字（自己從文章加的）最先學', () => {
    expect(words([card('easy', 5), { ...card('mine'), band: null }])).toEqual(['mine', 'easy']);
  });
  it('意思相近的字盡量不排在同一天', () => {
    const cards = [card('alleviate', 6, ['mitigate']), card('mitigate', 6), card('zebra', 6)];
    expect(words(cards, [], 2)).toEqual(['alleviate', 'zebra']);
    expect(words(cards, [seen('alleviate', 'review', at(20), at(10, 8))], 2)).toEqual(['zebra']);
  });
  it('只剩意思相近的字時照樣排', () => {
    expect(words([card('alleviate', 6, ['mitigate']), card('mitigate', 6)], [seen('alleviate', 'review', at(20), at(10, 8))])).toEqual(['mitigate']);
  });
});

describe('複習', () => {
  const cards = ['a', 'b', 'c', 'n'].map((w) => card(w));
  it('今天稍晚到期的也算今天，最久沒複習的在前，新卡在後', () => {
    const progress = [seen('a', 'review', at(10, 22)), seen('b', 'review', at(8)), seen('c', 'review', at(11, 9))];
    expect(queue(cards, progress)).toMatchObject({ reviews: 2, fresh: 1, nextDueAt: at(11, 9) });
    expect(words(cards, progress)).toEqual(['b', 'a', 'n']);
  });
  it('凌晨 4 點前到期的算今天', () => expect(words(cards, [seen('a', 'review', at(11, 3))], 0)).toEqual(['a']));
  it('答錯的卡時間到了就優先出現', () => {
    expect(words(cards, [seen('a', 'review', at(9)), seen('b', 'relearning', at(10, 8, 55))], 0)).toEqual(['b', 'a']);
  });
  it('答錯的卡時間還沒到，先排到最後', () => {
    expect(words(cards, [seen('a', 'review', at(9)), seen('b', 'relearning', at(10, 9, 10))], 1)).toEqual(['a', 'c', 'b']);
  });
  it('學習中的卡超過 20 分鐘才到期，今天先不出現', () => {
    expect(queue(cards, [seen('a', 'learning', at(10, 23))], 0)).toMatchObject({ cards: [], nextDueAt: at(10, 23) });
  });
});

it('只複習一組時，每日新字上限仍然算全部的卡', () => {
  const cards = ['a', 'b', 'c', 'd'].map((word) => card(word));
  const progress = new Map([['a', seen('a', 'review', at(9), at(10, 5))], ['d', seen('d', 'review', at(9))]]);
  const only = new Set(['b', 'c', 'd']);
  expect(buildQueue({ cards, progress, newLimit: 2, now: NOW, only }).cards.map(({ word }) => word)).toEqual(['d', 'b']);
});

describe('積太多時', () => {
  const words = ['a', 'b', 'c', 'd'];
  const overdue = (word: string, difficulty: number, day: number, reviewedAt = at(1)) => {
    const progress = seen(word, 'review', at(day));
    return { ...progress, srs: { ...progress.srs, difficulty, lastReviewAt: reviewedAt } };
  };
  const build = (progress: Progress[], reviewLimit: number) =>
    buildQueue({ cards: [...words, 'new'].map((word) => card(word)), progress: new Map(progress.map((item) => [item.cardId, item])), newLimit: 5, reviewLimit, now: NOW });

  it('每天只做到上限，簡單的先做，新字先停', () => {
    const queue = build([overdue('a', 9, 2), overdue('b', 3, 5), overdue('c', 6, 3), overdue('d', 8, 4)], 2);
    expect(queue.cards.map(({ word }) => word)).toEqual(['b', 'c']);
    expect(queue).toMatchObject({ waiting: 2, fresh: 0 });
    expect(queue.nextDueAt).toEqual(at(11, 4));
  });
  it('今天做過的算在上限裡', () => {
    const done = { ...overdue('a', 9, 20, at(10, 8)) };
    expect(build([done, overdue('b', 3, 5), overdue('c', 6, 3)], 2)).toMatchObject({ waiting: 1, reviews: 1 });
  });
  it('沒超過上限時照到期日，新字照學', () => {
    const queue = build([overdue('a', 9, 2), overdue('b', 3, 5)], 2);
    expect(queue.cards.map(({ word }) => word)).toEqual(['a', 'b', 'c', 'd', 'new']);
    expect(queue.waiting).toBe(0);
  });
});
