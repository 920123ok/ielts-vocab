import { expect, it } from 'vitest';
import { PATTERN_CARDS } from '../src/data/patterns';
import { cloze } from '../src/lib/cloze';

it('照順序挖空，整個字才算', () => {
  expect(cloze('It is so hot today that I stay in.', ['so', 'that'])).toEqual([
    { text: 'It is ', blank: false }, { text: 'so', blank: true }, { text: ' hot today ', blank: false },
    { text: 'that', blank: true }, { text: ' I stay in.', blank: false },
  ]);
  expect(cloze('Tomorrow I go to town.', ['to']).filter((piece) => piece.blank)).toHaveLength(1);
  expect(cloze('Tomorrow I go to town.', ['to'])[0]!.text).toBe('Tomorrow I go ');
});

it('找不到的不挖，句子不會少字', () => {
  expect(cloze('A b c.', ['x', '', 'b']).map((piece) => piece.text).join('')).toBe('A b c.');
  expect(cloze('A b c.', ['x'])).toEqual([{ text: 'A b c.', blank: false }]);
});

it.each(PATTERN_CARDS.map((card) => [card.word, card] as const))('%s 欄位完整', (_, card) => {
  const pattern = card.pattern!;
  for (const text of [card.zh, card.exampleZh, pattern.use, pattern.prompt, pattern.answer]) expect(text.trim()).not.toBe('');
  expect(cloze(card.example, pattern.blanks).filter((piece) => piece.blank).map((piece) => piece.text)).toEqual(pattern.blanks);
});

it('句型不重複', () => {
  expect(new Set(PATTERN_CARDS.map((card) => card.word)).size).toBe(PATTERN_CARDS.length);
});
