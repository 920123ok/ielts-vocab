import { expect, it } from 'vitest';
import { pick } from '../../src/library/browse';
import type { LibraryEntry } from '../../src/library/types';

const entry = (id: string, change: Partial<LibraryEntry> = {}): LibraryEntry => ({
  id, source: 'fym', title: id, date: '2025-01-01', added: '2026-12-29', topic: '健康', pic: 'pill', tier: 1, score: 0.5, words: 600, ...change,
});
const all = { tier: 1, topic: '', zhOnly: false, order: 'new' } as const;
const ids = (entries: LibraryEntry[]) => entries.map(({ id }) => id);

it('只列選到的等級、主題，也可以只看有中文的', () => {
  const list = [entry('a'), entry('b', { tier: 3 }), entry('c', { topic: '環境' }), entry('d', { zh: true })];
  expect(ids(pick(list, all))).toEqual(['a', 'c', 'd']);
  expect(ids(pick(list, { ...all, topic: '環境' }))).toEqual(['c']);
  expect(ids(pick(list, { ...all, zhOnly: true }))).toEqual(['d']);
});

it('最新的在前：先比放進來的日子，同一天比刊登日期', () => {
  const list = [entry('old', { date: '2026-12-01' }), entry('today', { added: '2026-12-30' }), entry('older', { date: '2020-01-01' })];
  expect(ids(pick(list, all))).toEqual(['today', 'old', 'older']);
});

it('由易到難', () => {
  expect(ids(pick([entry('hard', { score: 0.8 }), entry('easy', { score: 0.2 })], { ...all, order: 'easy' }))).toEqual(['easy', 'hard']);
});
