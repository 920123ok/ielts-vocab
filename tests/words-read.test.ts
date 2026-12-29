import { expect, it } from 'vitest';
import { WordsRead } from '../src/read/words-read';

const S = 1000;
/** 0.15 秒一字是每分鐘 400 字，比這快就當作滑過。 */
const blocks = ['one two three four five six seven eight nine ten', 'a b c d', '1990'];

it('停留夠久才算讀過', () => {
  const read = new WordsRead(blocks);
  read.show(0, 0);
  expect(read.hide(0, 1.4 * S)).toBe(0);
  read.show(0, 2 * S);
  expect(read.hide(0, 3.5 * S)).toBe(10);
});

it('同一段一次閱讀只算一次', () => {
  const read = new WordsRead(blocks);
  read.show(0, 0);
  expect(read.hide(0, 10 * S)).toBe(10);
  read.show(0, 20 * S);
  expect(read.hide(0, 30 * S)).toBe(0);
});

it('關閉時結算還在畫面上的段落', () => {
  const read = new WordsRead(blocks);
  read.show(0, 0);
  read.show(1, 0);
  read.show(2, 0);
  expect(read.hideAll(5 * S)).toBe(14);
  expect(read.hideAll(9 * S)).toBe(0);
});

it('沒出現過的段落不算', () => expect(new WordsRead(blocks).hide(1, 5 * S)).toBe(0));
