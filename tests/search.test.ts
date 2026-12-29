import { describe, expect, it } from 'vitest';
import { SEED_CARDS } from '../src/data/seed';
import { editDistance, searchCards } from '../src/lib/search';

const words = (query: string) => searchCards(SEED_CARDS, query).map((c) => c.word);

describe('searchCards', () => {
  it('空白查詢列出全部', () => expect(words('  ')).toHaveLength(50));
  it('不分大小寫，單字相符的排在同義詞相符的前面', () => expect(words('MITIGATE')).toEqual(['mitigate', 'alleviate']));
  it('可以搜尋中文', () => expect(words('都市化')).toEqual(['urbanisation']));
  it('可以搜尋搭配詞', () => expect(words('tax incentive')).toEqual(['incentive']));
  it('拼錯一兩個字母也找得到', () => {
    expect(words('infrastucture')).toEqual(['infrastructure']);
    expect(words('ubiquitious')).toEqual(['ubiquitous']);
  });
  it('太短或差太多時不猜', () => {
    expect(words('zzz')).toEqual([]);
    expect(words('xylophone')).toEqual([]);
  });
});

describe('editDistance', () => {
  it.each([
    ['cat', 'cat', 0],
    ['cat', 'cut', 1],
    ['cat', 'cart', 1],
    ['kitten', 'sitting', 3],
  ])('%s 和 %s 差 %i', (a, b, expected) => expect(editDistance(a, b, 3)).toBe(expected));
  it('超過上限時回傳上限加一', () => expect(editDistance('kitten', 'sitting', 1)).toBe(2));
});
