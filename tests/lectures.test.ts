import { expect, it } from 'vitest';
import { LECTURES } from '../src/listen/lectures';
import { TOPICS } from '../src/types';

it('每支大學影片都有代號、學校、主題和中英文片名，而且不重複', () => {
  for (const { id, school, topic, title, zh } of LECTURES) {
    expect(id, title).toMatch(/^[\w-]{11}$/);
    expect(school, title).not.toBe('');
    expect(TOPICS, title).toContain(topic);
    expect(title).not.toBe('');
    expect(zh, title).not.toBe('');
  }
  expect(new Set(LECTURES.map(({ id }) => id)).size).toBe(LECTURES.length);
});
it('每個主題都有大學影片', () => {
  for (const topic of TOPICS) expect(LECTURES.some((lecture) => lecture.topic === topic), topic).toBe(true);
});
