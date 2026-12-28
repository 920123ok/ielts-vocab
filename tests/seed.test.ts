import { describe, expect, it } from 'vitest';
import { SEED_CARDS } from '../src/data/seed';
import { BANDS, TOPICS } from '../src/types';

describe('示範卡', () => {
  it('有 50 張，單字不重複', () => {
    expect(SEED_CARDS).toHaveLength(50);
    expect(new Set(SEED_CARDS.map((c) => c.word)).size).toBe(50);
  });

  it('每個主題和每個程度都有卡', () => {
    for (const topic of TOPICS) expect(SEED_CARDS.some((c) => c.topics.includes(topic)), topic).toBe(true);
    for (const band of BANDS) expect(SEED_CARDS.some((c) => c.band === band), `Band ${band}`).toBe(true);
  });

  it.each(SEED_CARDS.map((c) => [c.word, c] as const))('%s 欄位完整', (word, card) => {
    for (const text of [card.pos, card.en, card.zh, card.exampleZh]) expect(text.trim()).not.toBe('');
    expect(card.ipa).toMatch(/^\/.+\/$/);
    expect(card.example.toLowerCase()).toContain(word);
    expect(card.collocations.length).toBeGreaterThan(0);
    expect(card.synonyms.length).toBeGreaterThan(0);
    expect(card.synonyms).not.toContain(word);
  });
});
