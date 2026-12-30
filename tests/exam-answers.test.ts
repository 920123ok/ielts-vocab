import { describe, expect, it } from 'vitest';
import { bandFor, isRight, mark, parseKey, type Word } from '../src/exam/answers';

/** 一列字，x 是每一塊的起點；字寬用每字 6 點估。 */
const row = (y: number, ...pieces: [x: number, text: string][]): Word[] => pieces.map(([x, text]) => ({ x, y, width: text.length * 6, height: 10, text }));

describe('讀出解答頁', () => {
  it('多欄並排、題號和答案分開放都讀得到', () => {
    const key = parseKey([
      ...row(700, [50, 'READING PASSAGE 1'], [300, 'READING PASSAGE 2']),
      ...row(680, [50, '1'], [70, 'FALSE'], [300, '14'], [320, 'viii']),
      ...row(660, [50, '2  NOT GIVEN'], [300, '15. (the) sea water']),
      ...row(640, [50, '3'], [70, '1995'], [300, '16'], [320, '12']),
    ]);
    expect(key).toEqual(new Map([[1, 'FALSE'], [14, 'viii'], [2, 'NOT GIVEN'], [15, '(the) sea water'], [3, '1995'], [16, '12']]));
  });
  it('兩題一組、順序不拘的，兩題都拿到全部答案', () => {
    const key = parseKey([...row(700, [50, '21&22'], [100, 'IN EITHER ORDER']), ...row(685, [100, 'B']), ...row(670, [100, 'D']), ...row(655, [50, '23'], [100, 'A'])]);
    expect(key.get(21)).toBe('B / D');
    expect(key.get(22)).toBe('B / D');
    expect(key.get(23)).toBe('A');
  });
  it('一頁有兩組題號時取前面那組，頁碼和標題不會變成答案', () => {
    const key = parseKey([...row(760, [50, 'Test 1']), ...row(700, [50, '1 A']), ...row(680, [50, '2 B']), ...row(400, [50, '1 C']), ...row(30, [280, '120'])]);
    expect(key).toEqual(new Map([[1, 'A'], [2, 'B']]));
  });
});

describe('對答案', () => {
  it.each([
    ['false', 'FALSE', true],
    ['F', 'FALSE', true],
    ['ng', 'NOT GIVEN', true],
    ['y', 'YES', true],
    ['the sea water', '(the) sea water', true],
    ['sea water', '(the) sea water', true],
    ['color', 'colour / color', true],
    ['colour/color', 'colour / color', false],
    ['part time', 'part-time', true],
    ['15,000', '15000', true],
    ['', 'A', false],
    ['VIII', 'viii', true],
    ['books', 'book(s)', true],
    ['book', 'book(s)', true],
    ['boat', 'book', false],
    ['early lunch', '(an) early lunch', true],
    ['events', 'opportunities // challenges // events', true],
    ['immediate past', '(likely) immediate future // immediate past', true],
    ['its appropriate causes', '(its) appropriate cause(s)', true],
    ['not given', 'NG', true],
    ['true', 'T', true],
    ['ash, lava and cinders', 'lava, ash, cinders (all required; any', true],
    ['lava, ash', 'lava, ash, cinders (all required; any order)', false],
  ])('%s 對 %s：%s', (answer, key, right) => expect(isRight(answer, key)).toBe(right));

  it('順序不拘的兩題填一樣，只算對一題；沒有解答的題不算', () => {
    expect(mark(['B', 'B', 'A', 'x'], ['B / D', 'B / D', 'A', ''], {})).toEqual([true, false, true, null]);
    expect(mark(['D', 'B'], ['B / D', 'B / D'], {})).toEqual([true, true]);
  });
  it('自己改判的優先', () => {
    expect(mark(['x', 'A'], ['A', 'A'], { 0: true, 1: false })).toEqual([true, false]);
  });
});

it('換算級分，只有滿 40 題才換', () => {
  expect(bandFor('reading', 30, 40)).toBe('7');
  expect(bandFor('reading', 40, 40)).toBe('8 以上');
  expect(bandFor('reading', 15, 40)).toBe('5');
  expect(bandFor('listening', 15, 40)).toBe('5 以下');
  expect(bandFor('reading', 10, 13)).toBeNull();
});
