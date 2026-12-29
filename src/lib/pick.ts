export const MASTERY = { new: '新字', hard: '常錯', learning: '學習中', known: '已熟' } as const;
export type Mastery = keyof typeof MASTERY;

/** 空字串是不限。 */
export interface Pick {
  mastery: Mastery | '';
  topic: string;
  band: string;
  from: string;
}
export const EVERYTHING: Pick = { mastery: '', topic: '', band: '', from: '' };
