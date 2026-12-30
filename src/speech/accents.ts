import type { VoiceInfo } from './voice';

/** 雅思官方列出英國、澳洲、紐西蘭、北美口音，排前面；其他是額外練習。 */
export const ACCENTS = [
  { id: 'GB', label: '英國', adjective: 'British', match: /british|england/i },
  { id: 'AU', label: '澳洲', adjective: 'Australian', match: /austral/i },
  { id: 'NZ', label: '紐西蘭', adjective: 'New Zealand', match: /zealand/i },
  { id: 'US', label: '美國', adjective: 'American', match: /america|united states/i },
  { id: 'CA', label: '加拿大', adjective: 'Canadian', match: /canad/i },
  { id: 'IE', label: '愛爾蘭', adjective: 'Irish', match: /irish|ireland/i },
  { id: 'ZA', label: '南非', adjective: 'South African', match: /south africa/i },
  { id: 'IN', label: '印度', adjective: 'Indian', match: /india/i },
] as const;
/** 雅思會考的四種：英、澳、紐、美。 */
export const EXAM_ACCENTS: readonly AccentId[] = ['GB', 'AU', 'NZ', 'US'];
/** 每題換口音的兩種設定。 */
export const MIXES: Readonly<Record<string, readonly AccentId[]>> = { exam: EXAM_ACCENTS, mix: ACCENTS.map(({ id }) => id) };
export type AccentId = (typeof ACCENTS)[number]['id'];

export const isAccent = (id: string): id is AccentId => ACCENTS.some((accent) => accent.id === id);

/** en-AU、en_AU 都是 AU；只寫 en 的是空字串。 */
export const regionOf = (voice: Pick<VoiceInfo, 'lang'>): string => /^en[-_]([a-z]{2})\b/i.exec(voice.lang)?.[1]?.toUpperCase() ?? '';

/** 這台裝置的語音按口音分組，照 ACCENTS 的順序，其餘放最後。 */
export function byAccent<T extends VoiceInfo>(voices: readonly T[]): { label: string; voices: T[] }[] {
  const groups = ACCENTS.map(({ id, label }) => ({ label, voices: voices.filter((voice) => regionOf(voice) === id) }));
  const rest = voices.filter((voice) => !isAccent(regionOf(voice)));
  return [...groups, { label: '其他', voices: rest }].filter((group) => group.voices.length > 0);
}

/** 隨機換一種口音，不和上一次一樣。 */
export function another<T>(choices: readonly T[], last: T | undefined, random = Math.random): T | undefined {
  const rest = choices.length > 1 ? choices.filter((choice) => choice !== last) : choices;
  return rest[Math.floor(random() * rest.length)];
}
