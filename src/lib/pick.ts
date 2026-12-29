import type { Progress } from '../study/schedule';
import { LONG_TERM_DAYS } from '../study/stats';

export const MASTERY = { new: '新字', hard: '常錯', learning: '學習中', known: '已熟' } as const;
export type Mastery = keyof typeof MASTERY;

/** 忘過這麼多次而且還不牢，算常錯。 */
const HARD_LAPSES = 2;

export function masteryOf(progress: Progress | undefined, memoryDays: (progress: Progress) => number): Mastery {
  if (!progress) return 'new';
  if (memoryDays(progress) >= LONG_TERM_DAYS) return 'known';
  return progress.srs.lapses >= HARD_LAPSES ? 'hard' : 'learning';
}

/** 空字串是不限。 */
export interface Pick {
  mastery: Mastery | '';
  topic: string;
  band: string;
  from: string;
}
export const EVERYTHING: Pick = { mastery: '', topic: '', band: '', from: '' };
