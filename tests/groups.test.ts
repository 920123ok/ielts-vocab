import { describe, expect, it } from 'vitest';
import { bandOf, groupsIn, inGroup, masteryOf, topicsOf } from '../src/lib/groups';
import { EVERYTHING } from '../src/lib/pick';
import type { Progress } from '../src/study/schedule';
import type { Card } from '../src/types';

const card = (word: string, more: Partial<Card> = {}): Card => ({
  id: `my-${word}`, word, ipa: '', pos: '', en: '', zh: '', example: '', exampleZh: '', collocations: [], synonyms: [], topics: [], band: null, ...more,
});
const seen = (cardId: string, days: number, lapses = 0): Progress => ({
  cardId, introducedAt: new Date(0),
  srs: { state: 'review', dueAt: new Date(0), lastReviewAt: new Date(0), stability: days, stabilityFast: days, difficulty: 5, reps: 3, lapses, scheduledDays: 1, learningStep: 0 },
});
const memoryDays = (progress: Progress) => progress.srs.stability;

describe('主題', () => {
  it('卡片寫好的優先，再看常見字表，最後看從哪篇文章來', () => {
    expect(topicsOf(card('disease', { topics: ['社會'] }))).toEqual(['社會']);
    expect(topicsOf(card('disease', { from: { title: 'A', topic: '經濟' } }))).toEqual(['健康']);
    expect(topicsOf(card('zzz', { from: { title: 'A', topic: '經濟' } }))).toEqual(['經濟']);
    expect(topicsOf(card('zzz'))).toEqual([]);
  });
  it('變化形和詞組也認得', () => {
    expect(topicsOf(card('Diseases'))).toEqual(['健康']);
    expect(topicsOf(card('infectious disease'))).toEqual(['健康']);
  });
});

it('沒標 Band 的字用 CEFR 換算', () => {
  expect(bandOf(card('mitigate', { band: 7 }))).toBe(7);
  expect(bandOf(card('disease'))).toBe(5);
  expect(bandOf(card('zzz'))).toBeNull();
});

it('熟悉度：忘過兩次而且還不牢的算常錯', () => {
  expect(masteryOf(undefined, memoryDays)).toBe('new');
  expect(masteryOf(seen('a', 3), memoryDays)).toBe('learning');
  expect(masteryOf(seen('a', 3, 2), memoryDays)).toBe('hard');
  expect(masteryOf(seen('a', 30, 2), memoryDays)).toBe('known');
});

it('每一組有幾張，條件可以疊加', () => {
  const cards = [card('disease', { from: { title: '書' } }), card('zzz', { from: { title: '書' } }), card('curriculum', { id: 'seed-curriculum', topics: ['教育'], band: 6 })];
  const progress = new Map([['my-disease', seen('my-disease', 30)]]);
  const groups = groupsIn(cards, progress, memoryDays);
  expect(groups.mastery).toEqual([['new', 2], ['known', 1]]);
  expect(groups.topic).toEqual([['教育', 1], ['健康', 1], ['未分類', 1]]);
  expect(groups.from).toEqual([['書', 2], ['內建', 1]]);
  const words = (pick: object) => cards.filter((one) => inGroup(one, { ...EVERYTHING, ...pick }, progress, memoryDays)).map(({ word }) => word);
  expect(words({})).toHaveLength(3);
  expect(words({ from: '書', mastery: 'new' })).toEqual(['zzz']);
  expect(words({ topic: '未分類' })).toEqual(['zzz']);
});
