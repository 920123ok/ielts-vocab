import { describe, expect, it } from 'vitest';
import { loadScheduler, type Progress, type Rating, type ReviewLog } from '../src/study/schedule';
import { activityByDay, calendar, describeDay, formatDay, formatMinutes, level, longTermByDay, readingSummary, retention, streak, sumMinutes, type StudyDay } from '../src/study/stats';

const NOW = new Date(2027, 0, 6, 20); // 週三
const day = (value: string, change: Partial<StudyDay> = {}): StudyDay => ({ day: value, reading: 0, review: 0, words: 0, lookups: 0, ...change });
const log = (at: Date, rating: Rating = 3, stateBefore: ReviewLog['stateBefore'] = 'review', cardId = 'a'): ReviewLog => ({ id: `${cardId}:${at.getTime()}`, cardId, at, rating, mode: 'meaning', stateBefore });

describe('每天的活動', () => {
  it('合併計時和複習次數，凌晨 4 點換日', () => {
    const activity = activityByDay([day('2027-01-05', { reading: 600 })], [log(new Date(2027, 0, 6, 2)), log(new Date(2027, 0, 6, 9))]);
    expect(activity.get('2027-01-05')).toMatchObject({ reading: 600, reviews: 1 });
    expect(activity.get('2027-01-06')).toMatchObject({ reading: 0, reviews: 1 });
  });

  it('區間總分鐘數含頭尾', () => {
    const activity = activityByDay([day('2026-12-30', { reading: 6000 }), day('2026-12-31', { reading: 90 }), day('2027-01-06', { review: 90 })], []);
    expect(sumMinutes(activity, NOW, 7)).toBe(3);
    expect(sumMinutes(activity, NOW, 7, 7)).toBe(100);
  });
});

describe('連續天數', () => {
  const run = (...days: string[]) => streak(activityByDay(days.map((d) => day(d, { reading: 60 })), []), NOW);
  it('今天還沒學，昨天以前的仍算數', () => expect(run('2027-01-04', '2027-01-05')).toBe(2));
  it('今天學了就加一天', () => expect(run('2027-01-05', '2027-01-06')).toBe(2));
  it('中間斷了就重算', () => expect(run('2027-01-03', '2027-01-05', '2027-01-06')).toBe(2));
  it('昨天和今天都沒學是 0', () => expect(run('2027-01-04')).toBe(0));
  it('只打開不到一分鐘不算', () => expect(streak(activityByDay([day('2027-01-06', { reading: 40 })], []), NOW)).toBe(0));
  it('只有複習紀錄、沒有計時也算', () => expect(streak(activityByDay([], [log(new Date(2027, 0, 6, 9))]), NOW)).toBe(1));
});

describe('月曆熱力圖', () => {
  it('每週從週日開始，最後一週只排到今天', () => {
    const weeks = calendar(activityByDay([], []), NOW, 3);
    expect(weeks.map((week) => week.length)).toEqual([7, 7, 4]);
    expect(weeks[0]![0]!.day).toBe('2026-12-20');
    expect(weeks[2]!.map((cell) => cell.day)).toEqual(['2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06']);
  });

  it('顏色分四級；沒計時但有複習是第一級', () => {
    const of = (seconds: number, reviews = 0) => level({ ...day('2027-01-06', { reading: seconds }), reviews });
    expect([0, 59, 60, 600, 1200, 2400].map((seconds) => of(seconds))).toEqual([0, 0, 1, 2, 3, 4]);
    expect(of(0, 3)).toBe(1);
  });
});

describe('記得率', () => {
  it('只看到期複習，重來算忘記', () => {
    const logs = [log(new Date(2027, 0, 5), 3), log(new Date(2027, 0, 5, 1), 1), log(new Date(2027, 0, 5, 2), 2), log(new Date(2027, 0, 5, 3), 1, 'new'), log(new Date(2027, 0, 5, 4), 1, 'relearning')];
    expect(retention(logs, NOW, 30)).toEqual({ remembered: 2, total: 3 });
  });
  it('30 天以前的不算', () => expect(retention([log(new Date(2026, 11, 1))], NOW, 30)).toEqual({ remembered: 0, total: 0 }));
});

describe('長期記憶', async () => {
  const scheduler = await loadScheduler();
  /** 每次都在到期時作答，回傳紀錄和最後的進度。 */
  const study = (cardId: string, ratings: Rating[], start: Date) => {
    let progress: Progress | undefined;
    const logs: ReviewLog[] = [];
    let now = start;
    for (const rating of ratings) {
      const result = scheduler.rate({ cardId, progress, rating, mode: 'meaning', now });
      progress = result.progress;
      logs.push(result.log);
      now = progress.srs.dueAt;
    }
    return { logs, progress: progress! };
  };

  it('記憶天數和套件排的間隔一致', () => {
    const { progress } = study('a', [3, 3], new Date(2026, 9, 1, 9));
    expect(scheduler.memoryDays(progress)).toBeCloseTo(progress.srs.scheduledDays, 6);
  });

  it('能撐 21 天才算進去，忘記後拿掉', () => {
    const { logs } = study('a', [3, 3, 1], new Date(2026, 9, 1, 9));
    const counts = longTermByDay(logs, scheduler, new Date(2026, 10, 20, 9));
    expect(counts[0]).toEqual({ day: '2026-10-01', count: 0 });
    expect(counts.at(-1)).toEqual({ day: '2026-11-20', count: 0 });
    expect(Math.max(...counts.map((point) => point.count))).toBe(1);
  });

  it('沒複習的日子沿用前一天，每天都有一點', () => {
    const { logs } = study('a', [3, 3], new Date(2026, 11, 20, 9));
    const counts = longTermByDay([...logs].reverse(), scheduler, NOW);
    expect(counts).toHaveLength(18);
    expect(counts.at(-1)!.count).toBe(1);
  });

  it('沒有紀錄就是空的', () => expect(longTermByDay([], scheduler, NOW)).toEqual([]));
});

describe('閱讀', () => {
  it('算字數、每 100 字查幾次、每分鐘幾字', () => {
    const activity = activityByDay([day('2027-01-06', { reading: 600, words: 900, lookups: 27 }), day('2026-12-01', { reading: 600, words: 500, lookups: 30 })], []);
    expect(readingSummary(activity, NOW, 30)).toEqual({ words: 900, minutes: 10, lookupsPer100: 3, wordsPerMinute: 90 });
    expect(readingSummary(activity, NOW, 30, 30)).toMatchObject({ words: 500, lookupsPer100: 6 });
  });
  it('字太少時不算比例', () => {
    const activity = activityByDay([day('2027-01-06', { reading: 30, words: 40, lookups: 5 })], []);
    expect(readingSummary(activity, NOW, 30)).toMatchObject({ words: 40, lookupsPer100: null, wordsPerMinute: null });
  });
});

describe('文字', () => {
  it('分鐘數', () => expect([0, 1, 59, 60, 80, 135].map((minutes) => formatMinutes(minutes))).toEqual(['0 分鐘', '1 分鐘', '59 分鐘', '1 小時', '1 小時 20 分鐘', '2 小時 15 分鐘']));
  it('日期帶星期', () => expect(formatDay('2027-01-04')).toBe('1 月 4 日（週一）'));
  it('一天的內容', () => {
    const at = (change: Partial<StudyDay>, reviews = 0) => describeDay({ ...day('2027-01-04', change), reviews });
    expect(at({ reading: 1200, review: 300 }, 12)).toBe('1 月 4 日（週一）：閱讀 20 分，複習 12 次、5 分');
    expect(at({}, 12)).toBe('1 月 4 日（週一）：複習 12 次');
    expect(at({ practice: 2400 })).toBe('1 月 4 日（週一）：練習 40 分');
    expect(at({ reading: 20 })).toBe('1 月 4 日（週一）：沒有紀錄');
  });
});
