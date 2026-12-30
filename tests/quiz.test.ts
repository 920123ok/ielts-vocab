import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lettersOn } from '../src/screens/quiz-map';
import { limitOf, lineOf, parseQuiz, QUIZZES, questionsOf, right, scoreOf, shownKey, toggle } from '../src/listen/quiz';

const read = (name: string) => JSON.parse(readFileSync(new URL(`../public/listen/${name}.json`, import.meta.url), 'utf8'));
const samples = read('index') as { id: string; part?: number; by?: string }[];

const parts = samples.filter(({ part }) => part).map(({ id }) => id);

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
        for (const at of question.echoes ?? []) expect(lineOf({ ...question, at }, lines), at).toBeGreaterThanOrEqual(0);
      } else expect(question.key.split('/')[0]!.split(' ').length).toBeLessThanOrEqual(2);
    }
    for (const { questions, kind } of groups) {
      const places = questions.map((question) => lineOf(question, lines));
      if (kind !== 'match' && kind !== 'two' && (kind !== 'pick' || parts.includes(id))) expect(places, questions.map(({ text }) => text).join('\n')).toEqual([...places].sort((a, b) => a - b));
    }
  });
  it('地圖題的選項就是圖上的字母', () => {
    const maps = [...QUIZZES.values()].flat().filter(({ kind }) => kind === 'map');
    expect(maps).toHaveLength(3);
    for (const { map, options } of maps) expect(options).toEqual(lettersOn(map!));
  });
  it('選擇題的正確答案不會老是同一個位置', () => {
    const places = [...QUIZZES.values()].flatMap(questionsOf).filter(({ options }) => options?.length === 3).map(({ options, key }) => options!.indexOf(key));
    for (const place of [0, 1, 2]) expect(places.filter((one) => one === place).length / places.length).toBeGreaterThan(0.2);
  });
  it('大小寫、數字寫法都算對，沒寫不算', () => {
    const flat = QUIZZES.get('flat')!;
    expect(scoreOf(flat, ['SECOND', 'six hundred and forty', ' water ', '', '18'])).toBe(4);
  });
  // 規則來自官方樣題和 Field (2008) 附的考題，見 README
  it.each(parts)('%s 照真題的規矩出題', (id) => {
    const groups = QUIZZES.get(id)!;
    const lines = (read(id) as [number, number, string][]).map(([at, end, text]) => ({ at, end, text }));
    const all = questionsOf(groups);
    expect(all).toHaveLength(10);
    const said = lines.map(({ text }) => text).join(' ').toLowerCase().replace(/[^a-z0-9' ]/g, '');
    for (const { kind, questions, options, title } of groups) {
      // 每個錯的選項錄音裡都提到過，才會讓人猶豫
      if (kind === 'pick') for (const { text, echoes } of questions) expect(echoes, text).toHaveLength(2);
      // 選項庫、配對和選兩個都要多給幾個用不到的
      if (options.length > 0 && kind !== 'map') expect(options.length, title).toBeGreaterThan(questions.length);
      // 題目要換句話說，不能連著五個字跟錄音一樣
      for (const { text, after = '' } of questions) {
        for (const piece of [text, after]) {
          const words = piece.toLowerCase().replace(/[^a-z0-9' ]/g, '').split(/\s+/).filter(Boolean);
          for (let at = 0; at + 5 <= words.length; at++) expect(said, piece).not.toContain(words.slice(at, at + 5).join(' '));
        }
      }
    }
  });
  // 官方樣題平均一題配 71 個字的錄音；陷阱的比例見 README
  it.each(['hall-booking', 'town-walk', 'walk-to-school', 'seaweed'])('%s 的錄音夠長，填空旁邊有陷阱', (id) => {
    const said = (read(id) as [number, number, string][]).map(([, , text]) => text).join(' ');
    expect(said.split(/\s+/).length).toBeGreaterThan(500);
    const gaps = questionsOf(QUIZZES.get(id)!).filter(({ options }) => !options);
    if (gaps.length > 0) expect(gaps.filter(({ traps }) => traps).length / gaps.length).toBeGreaterThanOrEqual(0.5);
  });
  it('陷阱就在答案附近，而且不會被算對', () => {
    for (const [id, groups] of QUIZZES) {
      const lines = (read(id) as [number, number, string][]).map(([at, end, text]) => ({ at, end, text }));
      for (const question of questionsOf(groups)) {
        for (const trap of question.traps ?? []) {
          const place = lineOf(question, lines);
          const near = lines.slice(Math.max(0, place - 5), place + 6).map(({ text }) => text).join(' ');
          expect(near.toLowerCase(), `${id}：${trap}`).toContain(trap.toLowerCase());
          expect(right(question, trap), trap).toBe(false);
        }
      }
    }
  });
  it('字數限制照答案算，寫法跟考卷一樣', () => {
    const limit = (rows: string) => limitOf(questionsOf(parseQuiz(`# a\n= gap | b\n${rows}`).get('a')!));
    expect(limit('x [rent @ y]')).toBe('ONE WORD ONLY');
    expect(limit('x [rent @ y]\nx [18/eighteen @ y]')).toBe('ONE WORD AND/OR A NUMBER');
    expect(limit('x [blue sky @ y]')).toBe('NO MORE THAN TWO WORDS');
    expect(limit('x [18 @ y]')).toBe('A NUMBER');
  });
  it('小標、提示行和表格不算題目', () => {
    const [notes, table] = parseQuiz('# a\n= form | T\n+ Head\n. Given: 5\nName: [Ann @ n]!\n= table | T | A | B\nrow | b [c/d @ e] f').get('a')!;
    expect(notes!.rows.map(({ head, cells }) => [head, cells[0]!.text])).toEqual([[true, 'Head'], [undefined, 'Given: 5'], [undefined, 'Name: [Ann @ n]!']]);
    expect(notes!.questions).toEqual([{ text: 'Name: ', key: 'Ann', at: 'n', after: '!' }]);
    expect(table!.heads).toEqual(['A', 'B']);
    expect(table!.questions).toEqual([{ text: 'b ', key: 'c/d', at: 'e', after: ' f' }]);
  });
  it('選兩個：可以取消，選滿不再加，先選哪個都算對', () => {
    const keys = ['a', 'b'];
    expect(toggle(keys, ['', ''], 'b')).toEqual(['', 'b']);
    expect(toggle(keys, ['', 'b'], 'x')).toEqual(['x', 'b']);
    expect(toggle(keys, ['x', 'b'], 'a')).toEqual(['x', 'b']);
    expect(toggle(keys, ['x', 'b'], 'x')).toEqual(['', 'b']);
    expect(toggle(keys, ['', 'x'], 'b')).toEqual(['x', 'b']);
  });
});
