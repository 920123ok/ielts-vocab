/** 凌晨 4 點換日，熬夜複習仍算在前一天。 */
const ROLLOVER_HOUR = 4;

export function dayStart(now: Date): Date {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), ROLLOVER_HOUR);
  if (now < start) start.setDate(start.getDate() - 1);
  return start;
}

export function dayEnd(now: Date): Date {
  const end = dayStart(now);
  end.setDate(end.getDate() + 1);
  return end;
}

const two = (n: number) => String(n).padStart(2, '0');

/** 換日後屬於哪一天，例如 2027-01-05。字串排序就是日期排序。 */
export function dayKey(at: Date): string {
  const start = dayStart(at);
  return `${start.getFullYear()}-${two(start.getMonth() + 1)}-${two(start.getDate())}`;
}

/** 今天往前數 back 天的日期代號。 */
export function dayBefore(now: Date, back: number): string {
  const start = dayStart(now);
  start.setDate(start.getDate() - back);
  return dayKey(start);
}
