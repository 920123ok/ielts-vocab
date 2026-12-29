import { expect, it } from 'vitest';
import { StudyClock } from '../src/study/clock';

const S = 1000;

it('兩次操作之間的時間都算', () => {
  const clock = new StudyClock(60 * S, 0);
  expect(clock.tick(10 * S)).toBe(10 * S);
  expect(clock.tick(25 * S)).toBe(15 * S);
});

it('放著不動只算到上限', () => {
  const clock = new StudyClock(60 * S, 0);
  expect(clock.tick(3600 * S)).toBe(60 * S);
  expect(clock.tick(3605 * S)).toBe(5 * S);
});

it('切到別的 app 時不算', () => {
  const clock = new StudyClock(60 * S, 0);
  expect(clock.pause(5 * S)).toBe(5 * S);
  expect(clock.tick(20 * S)).toBe(0);
  clock.resume(30 * S);
  expect(clock.tick(33 * S)).toBe(3 * S);
});

it('裝置時間往回調不會變成負的', () => expect(new StudyClock(60 * S, 50 * S).tick(10 * S)).toBe(0));
