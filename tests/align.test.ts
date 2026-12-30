import { expect, test } from 'vitest';
import { align, type Heard } from '../scripts/listen/align';

const say = (text: string, from: number): Heard[] => text.split(' ').map((word, index) => [word, from + index, from + index + 0.8]);

test('聽錯幾個字，每句的時間還是對得上，沒唸出來的句子拿掉', () => {
  const heard = [...say('Welcome to the show.', 0), ...say('The see was calm that mourning.', 10), ...say('Then the wind changed.', 17)];
  const { rows, covered } = align(['The sea was calm that morning.', 'A map of the coast is shown here.', 'Then the wind changed.'], heard);
  expect(rows).toEqual([[9.9, 15.95, 'The sea was calm that morning.'], [16.9, 20.95, 'Then the wind changed.']]);
  expect(covered).toBeCloseTo(10 / 18);
});

test('聽寫漏掉的句子，照前後的空檔補回時間', () => {
  const heard = [...say('The sea was calm that morning.', 0), ...say('Then the wind changed quickly.', 20)];
  const { rows } = align(['The sea was calm that morning.', 'Nobody on the beach noticed the small dark cloud in the west.', 'Then the wind changed quickly.'], heard);
  expect(rows.map(([at, end]) => [at, end])).toEqual([[0, 5.95], [5.95, 19.9], [19.9, 24.95]]);
});
