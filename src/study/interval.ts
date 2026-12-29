import { dayEnd, dayStart } from './day';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** 評分按鈕上的間隔，例如「10 分」「5 天」「2 個月」。 */
export function formatInterval(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / MINUTE));
  if (minutes < 60) return `${minutes} 分`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} 小時`;
  const days = Math.round(ms / DAY);
  if (days < 30) return `${days} 天`;
  if (days < 365) return `${Math.round(days / 30)} 個月`;
  return `${Number((days / 365).toFixed(1))} 年`;
}

export function formatNext(due: Date, now: Date): string {
  const end = dayEnd(now);
  if (due < end) return `今天 ${String(due.getHours()).padStart(2, '0')}:${String(due.getMinutes()).padStart(2, '0')}`;
  if (due < dayEnd(end)) return '明天';
  const day = dayStart(due);
  return `${day.getMonth() + 1} 月 ${day.getDate()} 日`;
}

/** 清單清空時的標題：當天稍後還有卡要再考，就不說今天做完了。 */
export const finishedTitle = (nextDueAt: Date | null, now: Date) =>
  nextDueAt && nextDueAt < dayEnd(now) ? '目前做完了' : '今天做完了';
