import { PICS } from '../data/pics.ts';
import { WORD_PICS } from '../data/word-pics.ts';

export interface Pic {
  name: string;
  emoji: string;
  tags: string[];
}

export const ALL_PICS: readonly Pic[] = PICS.trim().split('\n').map((line) => {
  const [name = '', emoji = '', tags = ''] = line.split('|');
  return { name, emoji, tags: tags ? tags.split(',') : [] };
});

export const PIC_NAMES: ReadonlySet<string> = new Set(ALL_PICS.map(({ name }) => name));

/** 單字卡的圖：存好的、示範卡配好的、同名的，最後找關鍵字相符而且意思最專一的。 */
export function pictureOf({ word, pic }: { word: string; pic?: string | undefined }): string | null {
  if (pic && PIC_NAMES.has(pic)) return pic;
  const key = word.trim().toLowerCase();
  const own = WORD_PICS[key] ?? key.replace(/\s+/g, '-');
  if (PIC_NAMES.has(own)) return own;
  const tagged = ALL_PICS.filter(({ tags }) => tags.includes(key));
  return tagged.sort((a, b) => a.tags.length - b.tags.length)[0]?.name ?? null;
}

const plain = (emoji: string) => emoji.replace(/\ufe0f/g, '');
const BY_EMOJI = new Map(ALL_PICS.filter(({ emoji }) => emoji).map(({ name, emoji }) => [plain(emoji), name]));

/** Gemini 照貼切程度給幾個表情符號，挑第一個還沒用過的；全用過就用最貼切的。 */
export function picByEmoji(emojis: readonly string[] | undefined, used: ReadonlySet<string>): string | undefined {
  const names = (emojis ?? []).flatMap((emoji) => BY_EMOJI.get(plain(emoji.trim())) ?? []);
  return names.find((name) => !used.has(name)) ?? names[0];
}
