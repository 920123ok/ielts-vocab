import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { kindOf, narrow, tilesOf, type Facet, type Item, type Path } from '../src/listen/index-path';
import { LECTURES } from '../src/listen/lectures';
import type { Sample } from '../src/listen/samples';

const samples = JSON.parse(readFileSync(new URL('../public/listen/index.json', import.meta.url), 'utf8')) as Sample[];
const items: Item[] = [
  ...samples.map((sample): Item => ({ kind: kindOf(sample), topic: sample.topic, done: false, sample })),
  ...LECTURES.map((film): Item => ({ kind: 'film', topic: film.topic, sub: film.sub, done: false, film })),
];
/** 每條路走到底，看到的清單。 */
const walk = (path: Path): Item[][] => {
  const { shown, next } = narrow(items, path);
  return next ? tilesOf(shown, next).flatMap(({ id }) => walk({ ...path, [next]: id })) : [shown];
};

it('從題型或主題進去，每一份清單都不長，而且沒有漏掉的', () => {
  for (const facet of ['kind', 'topic'] satisfies Facet[]) {
    const lists = tilesOf(items, facet).flatMap(({ id }) => walk({ [facet]: id }));
    expect(Math.max(...lists.map(({ length }) => length))).toBeLessThanOrEqual(20);
    expect(lists.flat()).toHaveLength(items.length);
  }
});
it('雅思前三部分的素材都有', () => {
  for (const id of ['part1', 'part2', 'part3']) expect(tilesOf(items, 'kind').find((tile) => tile.id === id)?.count).toBeGreaterThanOrEqual(5);
});
