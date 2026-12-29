import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { SEED_CARDS } from '../src/data/seed';
import { CLIP_VOICES, clipIndex } from '../src/speech/clips';

const index = clipIndex(SEED_CARDS);

it('單字和例句都查得到錄音', () => {
  expect(index.get('mitigate')).toBe('mitigate.mp3');
  expect(index.get(SEED_CARDS[0]!.example)).toBe(`${SEED_CARDS[0]!.word}.example.mp3`);
  expect(index.get('not a card')).toBeUndefined();
});

it.each(CLIP_VOICES.map((voice) => voice.id))('%s 的錄音檔齊全', (voice) => {
  const missing = [...index.values()].filter((file) => !existsSync(new URL(`../public/audio/${voice}/${file}`, import.meta.url)));
  expect(missing).toEqual([]);
});
