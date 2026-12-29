import { describe, expect, it } from 'vitest';
import { collect, mergeIndex } from '../../scripts/library/collect';
import type { Raw, Source } from '../../scripts/library/source';
import type { LibraryEntry } from '../../src/library/types';

const PARAGRAPH = 'The river gives water to many farms in the valley. People grow rice and fruit there, and they sell the food in the town. When the rain is late, the farmers have to walk a long way to find water for their animals.';
const raw = (id: string, change: Partial<Raw> = {}): Raw => ({
  title: `Title ${id}`, authors: 'Ann Lee', date: '2022-03-04', url: `https://example.org/${id}`,
  blocks: Array.from({ length: 6 }, () => ({ kind: 'text' as const, text: PARAGRAPH })), glossary: [], ...change,
});
const get = () => Promise.reject(new Error('測試不連網路'));

/** 清單上有 a～f；c 不適合、d 連線失敗、e 太短。 */
const reads: string[] = [];
const source: Source = {
  list: async () => ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, url: `https://example.org/${id}` })),
  read: async ({ id }) => {
    reads.push(id);
    if (id === 'c') return null;
    if (id === 'd') throw new TypeError('fetch failed');
    return raw(id, id === 'e' ? { blocks: [] } : {});
  },
};

describe('挑文章', () => {
  it('依序讀到額滿為止，已經有的和退過的不再讀', async () => {
    reads.length = 0;
    const result = await collect('sjk', source, { quota: 1, known: new Set(['a']), titles: new Set(), get, today: '2026-12-29' });
    expect(result.articles.map(({ id }) => id)).toEqual(['b']);
    expect(reads).toEqual(['b']);
  });

  it('記下退稿原因；連線失敗的不記，下次再試', async () => {
    const result = await collect('sjk', source, { quota: 9, known: new Set(), titles: new Set(['sjk Title b']), get, today: '2026-12-29' });
    expect(result.articles.map(({ id }) => id)).toEqual(['a', 'f']);
    expect(result.skipped).toEqual({ b: '重複', c: '不適合', e: '太短' });
    expect(result.errors).toEqual(['d: fetch failed']);
  });

  it('來源整個連不上時只回報錯誤', async () => {
    const result = await collect('sjk', { ...source, list: get }, { quota: 1, known: new Set(), titles: new Set(), get, today: '2026-12-29' });
    expect(result).toEqual({ articles: [], skipped: {}, errors: ['清單: 測試不連網路'] });
  });
});

describe('清單', () => {
  const entry = (id: string, added: string, date = '2022-01-01'): LibraryEntry => ({ id, source: 'sjk', title: id, date, added, topic: '環境', pic: 'herb', tier: 1, score: 0.1, words: 300 });

  it('新放進來的排前面，超過上限時拿掉最早放的', () => {
    const { articles, removed } = mergeIndex([entry('old', '2026-01-01'), entry('mid', '2026-05-01')], [entry('x', '2026-12-29', '2020-01-01'), entry('y', '2026-12-29', '2026-12-01')], 3);
    expect(articles.map(({ id }) => id)).toEqual(['y', 'x', 'mid']);
    expect(removed).toEqual(['old']);
  });
});
