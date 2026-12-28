import { expect, it } from 'vitest';
import { SEED_CARDS } from '../src/data/seed';
import { searchCards } from '../src/lib/search';

const words = (query: string) => searchCards(SEED_CARDS, query).map((c) => c.word);

it('空白查詢列出全部', () => expect(words('  ')).toHaveLength(50));
it('不分大小寫，單字相符的排在同義詞相符的前面', () => expect(words('MITIGATE')).toEqual(['mitigate', 'alleviate']));
it('可以搜尋中文', () => expect(words('都市化')).toEqual(['urbanisation']));
it('找不到時是空的', () => expect(words('zzz')).toEqual([]));
