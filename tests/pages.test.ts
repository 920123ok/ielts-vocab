import { expect, test } from 'vitest';
import type { Word } from '../src/exam/answers';
import { picturesToPdf } from '../src/exam/photos';
import { paragraphsOf } from '../src/read/pages';

const page = (...rows: [y: number, text: string, x?: number][]): Word[] => rows.map(([y, text, x = 50]) => ({ x, y, width: text.length * 5, height: 10, text }));

test('同一段的幾行接起來，行距變大就分段', () => {
  expect(paragraphsOf([page([700, 'The sea was'], [688, 'calm that morn-'], [676, 'ing.'], [650, 'Then it changed.'])])).toEqual([['The sea was calm that morning.', 'Then it changed.']]);
});
test('每頁都有的頁首和頁碼拿掉，跨頁的句子接起來', () => {
  const pages = [
    page([780, 'My Book'], [700, 'It was a long and'], [20, '1']),
    page([780, 'My Book'], [700, 'quiet night.'], [600, 'Nobody spoke.'], [20, '2']),
    page([780, 'My Book'], [700, 'Morning came.'], [20, '3']),
  ];
  expect(paragraphsOf(pages)).toEqual([['It was a long and quiet night.'], ['Nobody spoke.'], ['Morning came.']]);
});
test('換到下一欄時，沒講完的句子接著', () => {
  expect(paragraphsOf([page([100, 'The left column'], [700, 'ends here.', 300])])).toEqual([['The left column ends here.']]);
});
test('照片包成的 PDF，每個位置都對得上', () => {
  const text = new TextDecoder('latin1').decode(picturesToPdf([{ data: new Uint8Array([1, 2, 3]), width: 100, height: 200 }, { data: new Uint8Array([4]), width: 10, height: 10 }]));
  const start = Number(/startxref\n(\d+)/.exec(text)![1]);
  expect(text.slice(start, start + 4)).toBe('xref');
  const places = [...text.slice(start).matchAll(/^(\d{10}) 00000 n/gm)].map((match) => Number(match[1]));
  places.forEach((place, index) => expect(text.slice(place, place + 8)).toContain(`${index + 1} 0 obj`));
  expect(places).toHaveLength(8);
});
