import type { Card } from '../types';

export type ClipKind = 'word' | 'example';

/** 內建聲音，用 Kokoro 事先算好，放在 public/audio/<id>/。 */
export const CLIP_VOICES = [
  { id: 'bf_emma', label: 'Emma', note: '英式女聲' },
  { id: 'bm_george', label: 'George', note: '英式男聲' },
] as const;

export const isClipVoice = (id: string) => CLIP_VOICES.some((voice) => voice.id === id);

export const clipName = (word: string, kind: ClipKind) => `${word}${kind === 'example' ? '.example' : ''}.mp3`;

/** 從文字查錄音檔。沒有錄音的文字回傳 undefined，改用系統語音。 */
export function clipIndex(cards: readonly Card[]): Map<string, string> {
  return new Map(
    cards.flatMap((card) => [
      [card.word, clipName(card.word, 'word')],
      [card.example, clipName(card.word, 'example')],
    ]),
  );
}
