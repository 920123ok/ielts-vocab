import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { lookUp, shardOf } from '../src/read/dictionary';
import { SEED_CARDS } from '../src/data/seed';

const fromDisk = async (name: string) => {
  const file = new URL(`../public/dictionary/${name}.json`, import.meta.url);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
};

it('查得到意思、例句和詞性；變化過的字找原形', async () => {
  const entry = await lookUp('Mitigates', fromDisk);
  expect(entry?.word).toBe('mitigate');
  expect(entry?.parts[0]).toMatchObject({ pos: 'v.' });
  expect(entry?.parts[0]?.senses[0]?.definition).toMatch(/lessen/);
  expect((await lookUp('community', fromDisk))?.parts[0]?.senses.length).toBeGreaterThan(1);
});

it('片語、連字號、撇號都能查，查不到是 null', async () => {
  expect((await lookUp('take off', fromDisk))?.word).toBe('take off');
  expect((await lookUp('well-known', fromDisk))?.word).toBe('well-known');
  expect(await lookUp('zzqx', fromDisk)).toBeNull();
  expect(await lookUp('constructor', async () => ({}))).toBeNull();
  expect(await lookUp('2027', fromDisk)).toBeNull();
});

it('內建單字卡幾乎都查得到例句或解釋', async () => {
  const missing = [];
  for (const { word } of SEED_CARDS) if (!(await lookUp(word, fromDisk))) missing.push(word);
  expect(missing.length).toBeLessThanOrEqual(3);
});

it('檔名只有小寫字母', () => {
  expect(shardOf("don't")).toBe('do');
  expect(shardOf('community')).toBe('com');
});
