import { expect, it } from 'vitest';
import { SAMPLE, SAMPLE_NOTES } from '../src/data/sample';
import { unitAt } from '../src/read/annotate';

it('示範文章每一個字都有註解，難句都對得上', () => {
  const missing = SAMPLE.chapters[0]!.blocks.flatMap(({ text }, index) =>
    [...text.matchAll(/[A-Za-z]+/g)].filter((word) => !unitAt(SAMPLE_NOTES[index], word.index)).map((word) => word[0]),
  );
  expect(missing).toEqual([]);
  expect(SAMPLE_NOTES.map((note) => note.hard.length)).toEqual([1, 1, 0]);
});
