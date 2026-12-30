import { expect, test } from 'vitest';
import { guessTopic } from '../../src/library/topics';

test('自己匯入的文章：看得出來才標，看不出來就留空', () => {
  expect(guessTopic('Coral at risk', 'Warming oceans harm fish, forests and rivers.')).toBe('環境');
  expect(guessTopic('A letter', 'I met my old friend yesterday and we talked for hours.')).toBeNull();
  expect(guessTopic('', 'The school teacher asked the students about homework in the classroom. The bank lost money in the market and the company cut jobs.')).toBeNull();
});
