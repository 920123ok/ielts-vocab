import { expect, it } from 'vitest';
import { dayEnd, dayStart } from '../src/study/day';

it('凌晨 4 點以後算當天', () => {
  expect(dayStart(new Date(2027, 0, 5, 4, 0))).toEqual(new Date(2027, 0, 5, 4));
  expect(dayStart(new Date(2027, 0, 5, 23, 59))).toEqual(new Date(2027, 0, 5, 4));
});
it('凌晨 4 點以前算前一天', () => expect(dayStart(new Date(2027, 0, 1, 3, 59))).toEqual(new Date(2026, 11, 31, 4)));
it('一天結束在隔天凌晨 4 點', () => expect(dayEnd(new Date(2027, 0, 31, 12))).toEqual(new Date(2027, 1, 1, 4)));
