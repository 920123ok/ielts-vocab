import { expect, it } from 'vitest';
import { checkSpelling, choicesFor, modeFor } from '../src/study/mode';
import { planExam } from '../src/study/exam';
import type { Progress } from '../src/study/schedule';
import type { Card } from '../src/types';

const card = (word: string, more: Partial<Card> = {}): Card => ({
  id: word, word, ipa: '', pos: '', en: '', zh: '中文', example: '', exampleZh: '', collocations: [], synonyms: [], topics: [], band: null, ...more,
});
const seen = (lapses: number, reps: number): Progress => ({
  cardId: 'a', introducedAt: new Date(0),
  srs: { state: 'review', dueAt: new Date(0), lastReviewAt: new Date(0), stability: 3, stabilityFast: 3, difficulty: 5, reps, lapses, scheduledDays: 1, learningStep: 0 },
});
const mode = (practice: Parameters<typeof modeFor>[0]['practice'], progress?: Progress, one = card('a'), words = 10) =>
  modeFor({ card: one, progress, practice, words, memoryDays: () => 3 });

it('自動：常錯的字輪流換方式考，其他的看英文想中文', () => {
  expect(mode('auto', seen(0, 5))).toBe('meaning');
  expect(new Set([4, 5, 6].map((reps) => mode('auto', seen(2, reps))))).toEqual(new Set(['meaning', 'spelling', 'listening']));
});
it('指定方式時照指定；沒看過的字和句型卡例外', () => {
  expect(mode('spelling', seen(0, 1))).toBe('spelling');
  expect(mode('spelling')).toBe('meaning');
  expect(mode('listening', seen(0, 1), card('a'), 3)).toBe('meaning');
  expect(mode('spelling', seen(0, 1), card('a', { zh: '' }))).toBe('meaning');
  const pattern = { use: '', blanks: [], parts: [], prompt: '', answer: '' };
  expect(mode('listening', seen(0, 1), card('a', { pattern }))).toBe('meaning');
});
it('拼字不計較大小寫、前後空白和引號樣式', () => {
  expect(checkSpelling('  Take  Part ', 'take part')).toBe(true);
  expect(checkSpelling('don’t', "don't")).toBe(true);
  expect(checkSpelling('goverment', 'government')).toBe(false);
});
it('聽力選項挑拼法最像的，四個不重複，含正解', () => {
  const cards = ['affect', 'effect', 'infect', 'defect', 'umbrella', 'Affect'].map((word, index) => card(word, { id: String(index) }));
  expect(choicesFor(cards[0]!, cards)).toEqual(['affect', 'defect', 'effect', 'infect']);
});
it('考試倒數：新字要在考前一週學完', () => {
  const now = new Date(2027, 0, 10, 9);
  expect(planExam('2027-02-06', now, 100)).toEqual({ days: 27, perDay: 5 });
  expect(planExam('2027-01-12', now, 30)).toEqual({ days: 2, perDay: 15 });
  expect(planExam('2027-01-10', now, 30)).toEqual({ days: 0, perDay: 30 });
  expect(planExam('2027-02-06', now, 0)).toEqual({ days: 27, perDay: 0 });
  expect(planExam('2027-01-09', now, 30)).toBeNull();
  expect(planExam('', now, 30)).toBeNull();
});
