import { expect, test } from 'vitest';
import { PREFIXES, ROOTS } from '../src/data/roots';
import { SEED_CARDS } from '../src/data/seed';
import { ALL_ROOTS, chainOf, linkOf } from '../src/lib/chains';

const words = (word: string) => chainOf(word).roots.map((root) => root.links.map((link) => link.word));

test('同一個字根的字串在一起', () => {
  expect(words('suicide')[0]).toEqual(expect.arrayContaining(['genocide', 'pesticide', 'decide']));
  expect(words('suspect')[0]).toEqual(expect.arrayContaining(['inspect', 'respect']));
});

test('拆解標出字根和每一段的意思', () => {
  expect(linkOf('genocide')).toEqual({ word: 'genocide', zh: '種族滅絕', hint: '', parts: [{ text: 'geno', zh: '種族', root: false }, { text: 'cide', zh: '切、殺', root: true }] });
  expect(linkOf('suspect')).toMatchObject({ hint: '從底下偷看', parts: [{ text: 'su', zh: '下面' }, { text: 'spect', root: true }] });
  // 字尾不解釋，也不會被當成字首
  expect(linkOf('container')).toBeUndefined();
  expect(linkOf('perspective')!.parts.at(-1)).toEqual({ text: 'ive', zh: '', root: false });
});

test('有兩個字根的字，兩串都找得到', () => {
  expect(chainOf('biodiversity').roots.map((root) => root.forms[0])).toEqual(['bio', 'vers']);
});

test('字典裡沒有的變化，用詞形家族或原形去找', () => {
  expect(words('sustain')[0]).toContain('maintain');
  expect(words('Suspected')[0]).toContain('inspect');
});

test('詞形家族不含自己', () => {
  expect(chainOf('fluctuate').family).toEqual(['fluctuation']);
  expect(chainOf('deteriorate').family).toEqual(['deterioration']);
});

test('不規則的時態變化，從哪個形式查都一樣', () => {
  expect(chainOf('write').tenses).toEqual(['write', 'wrote', 'written']);
  expect(chainOf('wrote').tenses).toEqual(['write', 'wrote', 'written']);
  expect(chainOf('children').tenses).toEqual(['child', 'children']);
  expect(chainOf('policy').tenses).toEqual([]);
});

test('什麼都沒有的字', () => {
  expect(chainOf('zebra')).toEqual({ roots: [], family: [], tenses: [] });
});

test('示範卡幾乎都有東西可以串', () => {
  const alone = SEED_CARDS.filter(({ word }) => {
    const chain = chainOf(word);
    return !chain.roots.length && !chain.family.length;
  });
  expect(alone.map((card) => card.word)).toEqual([]);
});

test('字根資料寫法正確', () => {
  const prefixes = new Set(PREFIXES.trim().split(/[|\n]/).map((entry) => entry.split(' ')[0]));
  expect(ROOTS).not.toMatch(/;;|;$|\|$/m);
  for (const root of ALL_ROOTS) {
    expect(root.links.length, root.forms[0]).toBeGreaterThan(1);
    expect(new Set(root.links.map((link) => link.word)).size, root.forms[0]).toBe(root.links.length);
    for (const link of root.links) {
      expect(link.zh, link.word).toMatch(/^[\u4e00-\u9fff、]+$/);
      expect(link.parts.filter((part) => part.root).length, link.word).toBeGreaterThan(0);
      // 字根前面的每一段都要有意思
      for (const part of link.parts.slice(0, link.parts.findIndex((part) => part.root))) expect(part.zh, `${link.word} 的 ${part.text}`).not.toBe('');
    }
  }
  expect(prefixes.size).toBeGreaterThan(30);
});
