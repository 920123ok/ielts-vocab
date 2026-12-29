import { expect, it } from 'vitest';
import { chainOf, ownRootOf } from '../src/lib/chains';
import { googleSearch, youtubeSearch } from '../src/lib/outside';
import { shuffled } from '../src/lib/shuffle';
import { articlesWith, buildWordIndex } from '../src/library/word-index';
import { checkRoot } from '../src/read/annotate';
import { fill, isRough } from '../src/read/complete';
import type { Card } from '../src/types';

const card = (over: Partial<Card>): Card => ({ id: 'my-1', word: 'stormy', ipa: '', pos: '', en: '', zh: '有暴風雨的', example: '', exampleZh: '', collocations: [], synonyms: [], topics: [], band: null, ...over });
const raw = { form: 'storm', zh: '攪動', parts: [{ text: 'storm', zh: '攪動' }, { text: 'y', zh: '' }], hint: '天空被攪動', links: [{ word: 'brainstorm', zh: '腦力激盪' }, { word: 'stormy', zh: '自己' }, { word: '壞的', zh: 'x' }] };

it('Gemini 給的字根：拆解接不回原字就只留字根，沒有字根是 null', () => {
  expect(checkRoot('stormy', raw)).toMatchObject({ form: 'storm', links: [{ word: 'brainstorm' }], parts: [{ text: 'storm' }, { text: 'y' }] });
  expect(checkRoot('stormy', { ...raw, parts: [{ text: 'stor', zh: '' }] })!.parts).toEqual([]);
  expect(checkRoot('stormy', { ...raw, form: '' })).toBeNull();
  expect(checkRoot('stormy', undefined)).toBeNull();
});

it('存在卡上的字根，自己和同字根的字都找得到', () => {
  const cards = [card({ root: checkRoot('stormy', raw) })];
  expect(chainOf('stormy').roots).toEqual([]);
  expect(ownRootOf('stormy', cards)!.link).toMatchObject({ hint: '天空被攪動', parts: [{ text: 'storm', root: true }, { text: 'y', root: false }] });
  expect(ownRootOf('brainstorm', cards)!.link.parts).toEqual([{ text: 'brain', zh: '', root: false }, { text: 'storm', zh: '', root: true }]);
  expect(ownRootOf('calm', cards)).toBeUndefined();
});

it('補齊只填空的欄位，補過就不再問', () => {
  const old = card({ zh: '我寫的意思', synonyms: [] });
  expect(isRough(old)).toBe(true);
  const { id: _, ...made } = card({ zh: '別的', en: 'with storms', example: 'A stormy night.', exampleZh: '暴風雨的夜晚。', synonyms: ['wild'], root: null });
  const done = fill(old, made);
  expect(done).toMatchObject({ id: 'my-1', zh: '我寫的意思', en: 'with storms', synonyms: ['wild'], root: null });
  expect(isRough(done)).toBe(false);
  expect(isRough(card({ id: 'seed-1' }))).toBe(false);
});

it('打亂後一張不少，原本的不動', () => {
  const list = [1, 2, 3, 4, 5];
  expect(shuffled(list, () => 0)).toEqual([2, 3, 4, 5, 1]);
  expect(list).toEqual([1, 2, 3, 4, 5]);
});

it('文章照用到幾個字排；字形變化也算', () => {
  const block = (text: string) => ({ tag: 'p' as const, text });
  const index = buildWordIndex([
    { id: 'a', blocks: [block('The subsidy helped.')] },
    { id: 'b', blocks: [block('Farmers received subsidies despite the emissions.')] },
    { id: 'c', blocks: [block('A subsidy again.')] },
  ] as never);
  expect(articlesWith(index, ['subsidy', 'emission', 'constructor'], new Set(['c'])).map(({ id, words }) => [id, words.length])).toEqual([['b', 2], ['c', 1], ['a', 1]]);
});

it('外面的搜尋網址帶主題、單字和篩選', () => {
  const tube = new URL(youtubeSearch(['curb', 'emission'], '環境'));
  expect(tube.searchParams.get('search_query')).toBe('curb emission environment explained');
  expect(tube.searchParams.get('sp')).toBe('EgIoAQ==');
  const google = new URL(googleSearch(['curb', 'carbon footprint'], '環境'));
  expect(Object.fromEntries(google.searchParams)).toEqual({ as_q: 'environment', as_oq: 'curb "carbon footprint"', lr: 'lang_en', as_qdr: 'y' });
});
