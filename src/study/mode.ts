import { masteryOf } from '../lib/pick';
import type { Card } from '../types';
import type { Mode, Progress } from './schedule';

export const PRACTICE = [
  { id: 'auto', label: '自動', note: '常錯的字換成拼字和聽力' },
  { id: 'meaning', label: '看英文想中文', note: '' },
  { id: 'spelling', label: '看中文拼英文', note: '' },
  { id: 'listening', label: '聽發音選字', note: '' },
] as const;
export type Practice = (typeof PRACTICE)[number]['id'];

const CHOICES = 4;
const ROTATION: readonly Mode[] = ['meaning', 'spelling', 'listening'];

interface Input {
  card: Card;
  progress: Progress | undefined;
  practice: Practice;
  /** 單字卡總數，不夠湊選項就不考聽力。 */
  words: number;
  memoryDays: (progress: Progress) => number;
}

/** 這張卡這次怎麼考。沒看過的字先看英文，才有東西可以回想。 */
export function modeFor({ card, progress, practice, words, memoryDays }: Input): Mode {
  if (!progress || card.pattern) return 'meaning';
  const mode = practice !== 'auto' ? practice : masteryOf(progress, memoryDays) === 'hard' ? ROTATION[progress.srs.reps % ROTATION.length]! : 'meaning';
  if (mode === 'spelling' && !card.zh) return 'meaning';
  if (mode === 'listening' && words < CHOICES) return 'meaning';
  return mode;
}

const plain = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[‘’]/g, "'");
export const checkSpelling = (input: string, word: string) => plain(input) === plain(word);

/** 改幾個字母才會變成另一個字。 */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length]!;
}

/** 聽力的四個選項：正解加上三個拼法最像的字，依字母排。 */
export function choicesFor(card: Card, cards: readonly Card[]): string[] {
  const own = plain(card.word);
  const others = new Map(cards.filter((other) => !other.pattern && plain(other.word) !== own).map((other) => [plain(other.word), other.word]));
  const nearest = [...others].map(([key, word]) => ({ word, far: distance(own, key) })).sort((a, b) => a.far - b.far || a.word.localeCompare(b.word, 'en'));
  return [card.word, ...nearest.slice(0, CHOICES - 1).map(({ word }) => word)].sort((a, b) => a.localeCompare(b, 'en'));
}
