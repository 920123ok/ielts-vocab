import { expect, it } from 'vitest';
import { SEED_CARDS } from '../src/data/seed';
import { WORD_PICS } from '../src/data/word-pics';
import { PIC_NAMES, picByEmoji, pictureOf } from '../src/lib/pics';
import { choosePicture } from '../scripts/library/pictures';

it('示範卡每張都有圖，而且都不一樣', () => {
  const pics = SEED_CARDS.map((card) => pictureOf(card));
  expect(pics.filter((pic) => !pic || !PIC_NAMES.has(pic))).toEqual([]);
  expect(new Set(pics).size).toBe(SEED_CARDS.length);
  expect(Object.keys(WORD_PICS).sort()).toEqual(SEED_CARDS.map(({ word }) => word).sort());
});

it('自己加的字：先用存好的圖，再找同名或意思相關的圖，都沒有就不放', () => {
  expect(pictureOf({ word: 'storm', pic: 'tornado' })).toBe('tornado');
  expect(pictureOf({ word: 'Volcano' })).toBe('volcano');
  expect(pictureOf({ word: 'bumblebee' })).toBe('honeybee');
  expect(pictureOf({ word: 'nevertheless' })).toBeNull();
  expect(pictureOf({ word: 'storm', pic: '已經拿掉的圖' })).not.toBe('已經拿掉的圖');
});

it('從 Gemini 給的表情符號挑一張還沒用過的', () => {
  expect(picByEmoji(['🐝', '🌋'], new Set(['honeybee']))).toBe('volcano');
  expect(picByEmoji(['❤️'], new Set())).toBe('red-heart');
  expect(picByEmoji(['x'], new Set())).toBeUndefined();
  expect(picByEmoji(undefined, new Set())).toBeUndefined();
});

it('文章照標題配圖，用過的不再用，找不到相關的就用主題的圖', () => {
  const bees = { title: 'How Bees Make Honey', text: 'Bees live in a hive.', topic: '環境' as const };
  const first = choosePicture(bees, new Map());
  expect(['honeybee', 'honey-pot']).toContain(first);
  expect(choosePicture(bees, new Map([[first, 1]]))).not.toBe(first);
  expect(PIC_NAMES.has(choosePicture({ title: 'Xyz', text: '', topic: '健康' }, new Map()))).toBe(true);
});
