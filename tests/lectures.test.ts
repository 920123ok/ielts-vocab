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
it('有官方文字稿的，連到學校的網頁', () => {
  expect(LECTURES.find(({ id }) => id === 'O1Ppot9TzV8')?.script).toBe('https://www.sydney.edu.au/engage/events-sponsorships/sydney-ideas/2023/housing-crisis.html');
  expect(LECTURES.find(({ id }) => id === 'g8GnaWJYhHw')).not.toHaveProperty('script');
});
