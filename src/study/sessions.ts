import { TKB, YNSO, type Place } from '../data/exam-dates.ts';

export interface Session {
  /** YYYY-MM-DD，和設定裡的考試日期同一種寫法。 */
  day: string;
  /** 兩份資料都有這一場。 */
  sure: boolean;
}

/** 考前幾天截止報名、考後幾天出成績，都是抓保守的估計。 */
const CLOSES_BEFORE = 3;
const RESULT_AFTER = 2;

const two = (value: number) => String(value).padStart(2, '0');
/** month 從 1 算，超過 12 會進到下一年。 */
export function isoDay(year: number, month: number, date: number): string {
  const day = new Date(Date.UTC(year, month - 1, date));
  return `${day.getUTCFullYear()}-${two(day.getUTCMonth() + 1)}-${two(day.getUTCDate())}`;
}
export function shiftDay(day: string, by: number): string {
  const [year, month, date] = day.split('-').map(Number);
  return isoDay(year!, month!, date! + by);
}

function read(months: string): Set<string> {
  return new Set(
    months.split('/').flatMap((month, index) =>
      month.trim().split(/\s+/).filter(Boolean).flatMap((range) => {
        const [from, to = from] = range.split('-').map(Number);
        return Array.from({ length: to! - from! + 1 }, (_, at) => isoDay(2027, index + 1, from! + at));
      }),
    ),
  );
}

export function sessionsAt(place: Place): Session[] {
  const [one, other] = [read(TKB[place]), read(YNSO[place])];
  return [...new Set([...one, ...other])].sort().map((day) => ({ day, sure: one.has(day) && other.has(day) }));
}

/** 一場考試的三個日子。 */
export const windowOf = (day: string) => ({ closes: shiftDay(day, -CLOSES_BEFORE), exam: day, result: shiftDay(day, RESULT_AFTER) });

/** 一個月的格子，星期日開頭，前面用 null 補滿。 */
export function monthGrid(year: number, month: number): (string | null)[] {
  const blanks = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return [...Array.from({ length: blanks }, () => null), ...Array.from({ length }, (_, index) => isoDay(year, month, index + 1))];
}
