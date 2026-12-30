import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { PICS } from '../src/data/pics';
import { TOPICS } from '../src/types';
import { countWords } from '../src/write/issues';
import { choicesFor, FIXES, MODELS, starters } from '../src/write/models';

const pics = new Set(PICS.trim().split('\n').map((line) => line.split('|')[0]));

test('每篇範文都夠長，有題目、主題、小圖、段落作用和開頭', () => {
  expect(MODELS.length).toBeGreaterThanOrEqual(20);
  for (const { id, task, prompt, topic, pic, zh, paragraphs } of MODELS) {
    const words = countWords(paragraphs.map(({ pieces }) => pieces.map(({ text }) => text).join('')).join(' '));
    expect(words, id).toBeGreaterThanOrEqual(task === 1 ? 150 : 250);
    expect(TOPICS, id).toContain(topic);
    expect(pics, id).toContain(pic);
    expect(prompt && zh, id).toBeTruthy();
    for (const { role, starter, pieces } of paragraphs) expect(role && starter && pieces.some(({ zh: note }) => note), id).toBeTruthy();
  }
  expect(new Set(MODELS.map(({ prompt }) => prompt)).size).toBe(MODELS.length);
});

test('填空的選項有答案、不重複，每次都一樣', () => {
  for (const model of MODELS) {
    const blanks = model.paragraphs.flatMap(({ pieces }) => pieces.filter(({ zh }) => zh));
    expect(new Set(blanks.map(({ text }) => text)).size, model.id).toBe(blanks.length);
    for (const { text } of blanks) {
      const choices = choicesFor(model, text);
      expect(choices, model.id).toContain(text);
      expect(choices.length, `${model.id} ${text}`).toBeGreaterThanOrEqual(3);
      expect(new Set(choices).size).toBe(choices.length);
      expect(choicesFor(model, text)).toEqual(choices);
    }
  }
});

test('照架構寫會先放好每段的開頭', () => {
  expect(starters(MODELS[0]!).split('\n\n')).toHaveLength(MODELS[0]!.paragraphs.length);
});

test('改作文都有評分和內文，也有可用的小圖', () => {
  for (const { id, score, text, pic, topic } of FIXES) {
    expect(score, id).toBeGreaterThan(0);
    expect(countWords(text), id).toBeGreaterThan(100);
    expect(pics, id).toContain(pic);
    expect(TOPICS, id).toContain(topic);
  }
});

test('每段聽力示範都有稿子，時間往前走', () => {
  const read = (name: string) => JSON.parse(readFileSync(new URL(`../public/listen/${name}.json`, import.meta.url), 'utf8'));
  for (const { id, audio, seconds, pic, topic } of read('index')) {
    if (!audio) expect(readFileSync(new URL(`../public/listen/${id}.mp3`, import.meta.url)).length, id).toBeGreaterThan(100_000);
    expect(pics, id).toContain(pic);
    expect(TOPICS, id).toContain(topic);
    let before = 0;
    for (const [at, end, text] of read(id)) {
      expect(at, `${id} ${text}`).toBeGreaterThanOrEqual(before);
      expect(end, `${id} ${text}`).toBeGreaterThan(at);
      expect(end, id).toBeLessThanOrEqual(seconds + 5);
      before = end;
    }
  }
});
