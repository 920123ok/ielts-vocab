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
