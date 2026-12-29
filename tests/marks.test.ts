import { expect, it } from 'vitest';
import { segments } from '../src/read/annotate';
import { levelMarks, termMarks } from '../src/read/marks';
import { easiestLevelOf as levelOf } from '../src/library/words';

const text = 'The adolescent dogs show remarkable resilience.';
const words = (marks: { start: number; end: number }[], from = text) => marks.map(({ start, end }) => from.slice(start, end));

it('只標 B2 以上的字，並附上等級', () => {
  const marks = levelMarks(text, levelOf);
  expect(words(marks)).toContain('resilience');
  expect(words(marks)).not.toContain('dogs');
  expect(marks.every(({ level }) => ['B2', 'C1', 'C2'].includes(level))).toBe(true);
});

it('means、left、expected 這種字照動詞算，不當成難字', () => {
  expect(words(levelMarks('It means he left as expected.', levelOf), 'It means he left as expected.')).toEqual([]);
});

it('作者解釋過的詞只標第一次出現，大小寫和複數都算', () => {
  const body = 'Neurons talk. A neuron is a cell.';
  expect(termMarks([body, body], [{ term: 'Neuron', en: 'a nerve cell' }]).map((marks) => words(marks, body))).toEqual([['Neurons'], []]);
});

it('詞不會標在別的字中間', () => {
  expect(termMarks(['The cation moved.'], [{ term: 'Cat', en: 'x' }])).toEqual([[]]);
});

it('分段時帶上等級和詞', () => {
  const list = segments('A neuron sleeps', undefined, null, [{ start: 2, end: 8, level: 'C1' }, { start: 2, end: 8, term: { term: 'Neuron', en: 'x' } }]);
  expect(list.map(({ text, level, term }) => [text, level, term?.term])).toEqual([['A ', undefined, undefined], ['neuron', 'C1', 'Neuron'], [' sleeps', undefined, undefined]]);
});
