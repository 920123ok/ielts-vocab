import { describe, expect, it } from 'vitest';
import { levelOf } from '../../src/library/words';

describe('單字等級', () => {
  it('查得到原形', () => {
    expect(levelOf('about')).toBe('A1');
    expect(levelOf('timid')).toBe('C1');
  });

  it('大小寫、直撇和彎撇都算同一個字', () => {
    expect(levelOf('About')).toBe('A1');
    expect(levelOf('dog’s')).toBe(levelOf('dog'));
    expect(levelOf("dog's")).toBe(levelOf('dog'));
  });

  it.each([
    ['studies', 'study'], ['stopped', 'stop'], ['making', 'make'], ['boxes', 'box'], ['tried', 'try'],
    ['bigger', 'big'], ['easiest', 'easy'], ['absorbs', 'absorb'], ['tying', 'tie'], ['accumulated', 'accumulate'],
  ])('規則變化 %s 用 %s 的等級', (form, base) => {
    expect(levelOf(base)).not.toBeNull();
    expect(levelOf(form)).toBe(levelOf(base));
  });

  it.each([['went', 'go'], ['children', 'child'], ['mice', 'mouse'], ['taught', 'teach'], ['knives', 'knife'], ['arose', 'arise']])(
    '不規則變化 %s 用 %s 的等級',
    (form, base) => {
      expect(levelOf(base)).not.toBeNull();
      expect(levelOf(form)).toBe(levelOf(base));
    },
  );

  it('一個字有幾種詞性時用最淺的等級', () => {
    expect(levelOf('book')).toBe('A1');
  });

  it('縮寫式不算生字', () => {
    for (const word of ['didn’t', "it's", 'we’re', 'I’ll', "can't", 'they’ve']) expect(levelOf(word)).toBe('A1');
  });

  it('連字號的複合字看最難的那一部分', () => {
    expect(levelOf('ten-year-old')).toBe('A1');
    expect(levelOf('self-timid')).toBe('C1');
  });

  it('表上沒有的字回傳 null', () => {
    expect(levelOf('macaque')).toBeNull();
  });
});
