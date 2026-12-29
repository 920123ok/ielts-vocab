import { dayStart } from './day';

/** 考前這幾天只複習，不學新字。 */
const REVIEW_ONLY_DAYS = 7;

/** 離考試幾天，以及每天要學幾個新字才學得完。沒填日期或已經考完是 null。 */
export function planExam(exam: string, now: Date, unseen: number): { days: number; perDay: number } | null {
  const [year, month, date] = exam.split('-').map(Number);
  if (!year || !month || !date) return null;
  const today = dayStart(now);
  const days = Math.round((Date.UTC(year, month - 1, date) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86_400_000);
  if (days < 0) return null;
  const learning = Math.max(1, days > REVIEW_ONLY_DAYS ? days - REVIEW_ONLY_DAYS : days);
  return { days, perDay: Math.ceil(unseen / learning) };
}
