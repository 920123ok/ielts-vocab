import { dayBefore, dayKey, dayStart } from './day';
import type { Progress, ReviewLog, Scheduler } from './schedule';

/** 一天的學習紀錄。時間單位是秒。複習次數從 ReviewLog 算，不重複存。 */
export interface StudyDay {
  day: string;
  reading: number;
  review: number;
  /** 寫題本和作文；比較晚加的，舊紀錄沒有。 */
  practice?: number;
  /** 讀了幾個英文字。 */
  words: number;
  /** 閱讀時點了幾次單字。 */
  lookups: number;
}

export interface Activity extends StudyDay {
  reviews: number;
}

export type ActivityMap = ReadonlyMap<string, Activity>;

const empty = (day: string): Activity => ({ day, reading: 0, review: 0, words: 0, lookups: 0, reviews: 0 });

export function activityByDay(days: readonly StudyDay[], logs: readonly ReviewLog[]): ActivityMap {
  const map = new Map(days.map((day) => [day.day, { ...day, reviews: 0 }]));
  for (const log of logs) {
    const key = dayKey(log.at);
    const activity = map.get(key) ?? empty(key);
    activity.reviews++;
    map.set(key, activity);
  }
  return map;
}

/** 最近 length 天；skip 往前跳過幾天，用來和上一段期間比較。由舊到新。 */
export const lastDays = (activity: ActivityMap, now: Date, length: number, skip = 0): Activity[] =>
  Array.from({ length }, (_, index) => {
    const day = dayBefore(now, skip + length - 1 - index);
    return activity.get(day) ?? empty(day);
  });

const seconds = (day: StudyDay) => day.reading + day.review + (day.practice ?? 0);
export const minutesOf = (day: StudyDay) => Math.round(seconds(day) / 60);

export const sumMinutes = (activity: ActivityMap, now: Date, length: number, skip = 0): number =>
  Math.round(lastDays(activity, now, length, skip).reduce((sum, day) => sum + seconds(day), 0) / 60);

const isActive = (day: Activity) => seconds(day) >= 60 || day.reviews > 0;

/** 連續學了幾天。今天還沒學時，先算到昨天。 */
export function streak(activity: ActivityMap, now: Date): number {
  const active = (back: number) => isActive(activity.get(dayBefore(now, back)) ?? empty(''));
  let back = active(0) ? 0 : 1;
  let count = 0;
  while (active(back)) {
    count++;
    back++;
  }
  return count;
}

/** 熱力圖顏色的分界（分鐘）。 */
export const LEVELS = [1, 10, 20, 40] as const;

export const level = (day: Activity): number =>
  isActive(day) ? Math.max(1, LEVELS.filter((minutes) => seconds(day) >= minutes * 60).length) : 0;

/** 熱力圖的格子：一週一欄，從週日開始，最後一週只排到今天。 */
export function calendar(activity: ActivityMap, now: Date, weeks: number): Activity[][] {
  const today = dayStart(now).getDay();
  return Array.from({ length: weeks }, (_, week) =>
    Array.from({ length: week === weeks - 1 ? today + 1 : 7 }, (_, weekday) => {
      const day = dayBefore(now, (weeks - 1 - week) * 7 + today - weekday);
      return activity.get(day) ?? empty(day);
    }),
  );
}

/** 到期複習時還記得幾次。新卡和當天重複的練習不算。 */
export function retention(logs: readonly ReviewLog[], now: Date, days: number): { remembered: number; total: number } {
  const from = dayBefore(now, days - 1);
  const due = logs.filter((log) => log.stateBefore === 'review' && dayKey(log.at) >= from);
  return { remembered: due.filter((log) => log.rating > 1).length, total: due.length };
}

/** 記憶能撐過這麼多天就算長期記憶，和 Read Frog、Anki 的「成熟」同一個標準。 */
export const LONG_TERM_DAYS = 21;

/** 從第一次複習到今天，每天有幾張卡在長期記憶裡。用紀錄重算，不必另外存。 */
export function longTermByDay(logs: readonly ReviewLog[], scheduler: Scheduler, now: Date): { day: string; count: number }[] {
  const sorted = [...logs].sort((a, b) => a.at.getTime() - b.at.getTime());
  if (!sorted[0]) return [];
  const progress = new Map<string, Progress>();
  const lasting = new Set<string>();
  const points: { day: string; count: number }[] = [];
  const cursor = dayStart(sorted[0].at);
  let index = 0;
  for (let day = dayKey(cursor); day <= dayKey(now); day = dayKey(cursor)) {
    for (; index < sorted.length && dayKey(sorted[index]!.at) <= day; index++) {
      const { cardId, rating, mode, at } = sorted[index]!;
      const next = scheduler.rate({ cardId, progress: progress.get(cardId), rating, mode, now: at }).progress;
      progress.set(cardId, next);
      if (scheduler.memoryDays(next) >= LONG_TERM_DAYS) lasting.add(cardId);
      else lasting.delete(cardId);
    }
    points.push({ day, count: lasting.size });
    cursor.setDate(cursor.getDate() + 1);
  }
  return points;
}

/** 字數太少時比例沒有意義。 */
const ENOUGH_WORDS = 200;

export function readingSummary(activity: ActivityMap, now: Date, length: number, skip = 0) {
  const days = lastDays(activity, now, length, skip);
  const sum = (key: 'reading' | 'words' | 'lookups') => days.reduce((total, day) => total + day[key], 0);
  const words = sum('words');
  const minutes = sum('reading') / 60;
  const enough = words >= ENOUGH_WORDS && minutes >= 1;
  return {
    words,
    minutes: Math.round(minutes),
    lookupsPer100: enough ? (sum('lookups') / words) * 100 : null,
    wordsPerMinute: enough ? Math.round(words / minutes) : null,
  };
}

export function formatMinutes(total: number, unit = '分鐘'): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours === 0) return `${minutes} ${unit}`;
  return minutes ? `${hours} 小時 ${minutes} ${unit}` : `${hours} 小時`;
}

export const monthDay = (day: string) => `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;
export const formatDay = (day: string) => `${monthDay(day)}（週${'日一二三四五六'[new Date(`${day}T12:00`).getDay()]}）`;

export function describeDay(day: Activity): string {
  const reading = Math.round(day.reading / 60);
  const review = Math.round(day.review / 60);
  const practice = Math.round((day.practice ?? 0) / 60);
  const parts = [
    reading > 0 && `閱讀 ${formatMinutes(reading, '分')}`,
    day.reviews > 0 ? `複習 ${day.reviews} 次${review > 0 ? `、${formatMinutes(review, '分')}` : ''}` : review > 0 && `複習 ${formatMinutes(review, '分')}`,
    practice > 0 && `練習 ${formatMinutes(practice, '分')}`,
  ].filter(Boolean);
  return `${formatDay(day.day)}：${parts.join('，') || '沒有紀錄'}`;
}
