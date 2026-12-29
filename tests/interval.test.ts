import { expect, it } from 'vitest';
import { formatInterval, formatNext } from '../src/study/interval';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
it.each([
  [20_000, '1 分'],
  [10 * MIN, '10 分'],
  [14.3 * 60 * MIN, '14 小時'],
  [23.9 * 60 * MIN, '1 天'],
  [4.78 * DAY, '5 天'],
  [29 * DAY, '29 天'],
  [54 * DAY, '2 個月'],
  [359 * DAY, '12 個月'],
  [400 * DAY, '1.1 年'],
  [730 * DAY, '2 年'],
])('%d 毫秒顯示為 %s', (ms, text) => expect(formatInterval(ms)).toBe(text));

it.each([
  [new Date(2027, 0, 10, 23, 5), '今天 23:05'],
  [new Date(2027, 0, 11, 3), '今天 03:00'],
  [new Date(2027, 0, 11, 4), '明天'],
  [new Date(2027, 0, 12, 4), '1 月 12 日'],
])('下一次時間 %s', (due, text) => expect(formatNext(due, new Date(2027, 0, 10, 9))).toBe(text));
