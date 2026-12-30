import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lineOf, QUIZZES, questionsOf, right, scoreOf, shownKey } from '../src/listen/quiz';

const read = (name: string) => JSON.parse(readFileSync(new URL(`../public/listen/${name}.json`, import.meta.url), 'utf8'));
const samples = read('index') as { id: string; part?: number; by?: string }[];

describe('聽力題目', () => {
  it('雅思題型和大學教材每段都有題目', () => {
    expect([...QUIZZES.keys()].sort()).toEqual(samples.filter(({ part, by }) => part || by).map(({ id }) => id).sort());
  });
  it.each([...QUIZZES])('%s 的答案都找得到，照錄音順序出題', (id, groups) => {
    const lines = (read(id) as [number, number, string][]).map(([at, end, text]) => ({ at, end, text }));
    const all = questionsOf(groups);
    expect(all.length).toBeGreaterThanOrEqual(7);
    for (const question of all) {
      expect(lineOf(question, lines), `${question.text}：${question.at}`).toBeGreaterThanOrEqual(0);
      expect(right(question, shownKey(question)), question.text).toBe(true);
      if (question.options) {
        expect(question.options).toContain(question.key);
        expect(new Set(question.options).size).toBe(question.options.length);
      } else expect(question.key.split('/')[0]!.split(' ').length).toBeLessThanOrEqual(2);
    }
    for (const { questions, kind } of groups) {
      const places = questions.map((question) => lineOf(question, lines));
      if (kind === 'gap') expect(places, questions.map(({ text }) => text).join('\n')).toEqual([...places].sort((a, b) => a - b));
    }
  });
  it('選擇題的正確答案不會老是同一個位置', () => {
    const places = [...QUIZZES.values()].flatMap(questionsOf).filter(({ options }) => options?.length === 3).map(({ options, key }) => options!.indexOf(key));
    for (const place of [0, 1, 2]) expect(places.filter((one) => one === place).length / places.length).toBeGreaterThan(0.2);
  });
  it('大小寫、數字寫法都算對，沒寫不算', () => {
    const flat = QUIZZES.get('flat')!;
    expect(scoreOf(flat, ['SECOND', 'six hundred and forty', ' water ', '', '18'])).toBe(4);
  });
});
