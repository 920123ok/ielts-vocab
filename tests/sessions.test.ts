import { expect, it } from 'vitest';
import { PLACES, type Place } from '../src/data/exam-dates';
import { monthGrid, sessionsAt, shiftDay, windowOf } from '../src/study/sessions';

it('兩份資料都有的才算確定', () => {
  const kaohsiung = new Map(sessionsAt('kaohsiung').map(({ day, sure }) => [day, sure]));
  expect(kaohsiung.get('2027-01-09')).toBe(true);
  expect(kaohsiung.get('2027-01-08')).toBe(false); // 只有 TKB
  expect(kaohsiung.get('2027-01-06')).toBe(false); // 只有洋碩
  expect(kaohsiung.has('2027-01-07')).toBe(false);
});
it('台北照 TKB 的「未舉辦」清單扣除', () => {
  const sure = new Set(sessionsAt('taipei').filter((one) => one.sure).map(({ day }) => day));
  for (const day of ['01-06', '01-13', '01-15', '01-20', '01-27', '02-03', '02-10', '02-17', '02-24', '03-03', '03-31', '04-07', '04-28']) expect(sure.has(`2027-${day}`), day).toBe(false);
  for (const day of ['01-05', '02-02', '02-11', '03-30', '04-30', '05-22']) expect(sure.has(`2027-${day}`), day).toBe(true);
});
it('每個日期都是真的日子，而且由早到晚', () => {
  for (const place of Object.keys(PLACES) as Place[]) {
    const days = sessionsAt(place).map(({ day }) => day);
    expect(days.length).toBeGreaterThan(10);
    expect(days).toEqual([...days].sort());
    expect(days.every((day) => day >= '2027-01-02' && day <= '2027-05-28')).toBe(true);
  }
});
it('報名截止和出分日會跨月、跨年', () => {
  expect(windowOf('2027-01-02')).toEqual({ closes: '2026-12-30', exam: '2027-01-02', result: '2027-01-04' });
  expect(shiftDay('2027-03-01', -1)).toBe('2027-02-28');
});
it('月曆從星期日開始排', () => {
  const january = monthGrid(2027, 1); // 2027/1/1 是星期五
  expect(january.slice(0, 6)).toEqual([null, null, null, null, null, '2027-01-01']);
  expect(january).toHaveLength(36);
  expect(monthGrid(2027, 2)).toHaveLength(29);
});
