import { describe, expect, it } from 'vitest';
import { applyFix, countWords, merge, ownIssues, segments, type Issue } from '../src/write/issues';
import { overall, reviewFrom } from '../src/write/review';

const fixed = (text: string) => {
  const [issue] = ownIssues(text);
  return issue ? applyFix(text, issue, issue.fixes[0]!) : text;
};

describe('中文母語者常犯的錯', () => {
  it.each([
    ['In the one hand, it is cheap.', 'On the one hand, it is cheap.'],
    ['There is many problems.', 'There are many problems.'],
    ['She suggested me to go there.', 'She suggested that I go there.'],
    ['Many peoples like it.', 'Many people like it.'],
    ['Some people thinks so.', 'Some people think so.'],
    ['However, some parents thinks so.', 'However, some parents think so.'],
    ['The number of cars have increased.', 'The number of cars has increased.'],
    ['They do not has buses.', 'They do not have buses.'],
    ['Although it is cheap, but it is slow.', 'Although it is cheap, it is slow.'],
    ['Because it rained, so we left.', 'Because it rained, we left.'],
    ['This is more better.', 'This is better.'],
    ['In my opinion, I think that cars are bad.', 'In my opinion, cars are bad.'],
    ['We can\'t agree.', 'We cannot agree.'],
    ['However, it reduce pollution.', 'However, it reduces pollution.'],
  ])('%s', (wrong, right) => expect(fixed(wrong)).toBe(right));

  it.each([
    'There is a lot of traffic.',
    'The number of people who have cars is rising.',
    'The health of some people is poor.',
    'Some news has spread.',
    'Most business has moved online.',
    'The peoples of Africa are diverse.',
    'Does it reduce pollution?',
    'It can help it reduce waste.',
    'It is cheap, but it is slow.',
    'Because it rained, the road was so wet.',
    'A number of cars have been sold.',
    'She suggested a plan to me.',
  ])('正確的不誤報：%s', (text) => expect(ownIssues(text)).toEqual([]));
});

describe('標記位置', () => {
  const issue = (start: number, end: number, from: string): Issue => ({ start, end, text: from, kind: '文法', message: '', fixes: [] });
  it('重疊時留自己寫的規則', () => {
    expect(merge([issue(4, 9, 'a')], [issue(0, 5, 'b'), issue(9, 12, 'c')]).map(({ text }) => text)).toEqual(['a', 'c']);
  });
  it('切成一段一段，改過字後對不上的不標', () => {
    expect(segments('I has it', [issue(2, 5, 'has')]).map(({ text, issue: found }) => [text, !!found])).toEqual([['I ', false], ['has', true], [' it', false]]);
    expect(segments('We has it', [issue(2, 5, 'has')])).toHaveLength(1);
  });
});

it('數字數，和電腦考一樣用空白隔開', () => {
  expect(countWords('  A well-known fact:  20% of us.\n\nYes ')).toBe(7);
  expect(countWords('')).toBe(0);
});

describe('Gemini 的批改', () => {
  const raw = { task: { band: 6, note: 'a' }, coherence: { band: 6, note: 'b' }, vocabulary: { band: 7, note: 'c' }, grammar: { band: 6, note: 'd' }, fixes: [{ from: 'he go', to: 'he goes', why: 'x' }, { from: '沒有這句', to: 'y', why: 'z' }], next: 'n' };
  it('總分四捨五入到最近的半級', () => {
    expect(overall([6, 6, 7, 6])).toBe(6.5);
    expect(overall([6, 6, 6, 6])).toBe(6);
    expect(overall([7, 7, 7, 6])).toBe(7);
  });
  it('原文裡找不到的句子丟掉，分數限制在 0 到 9', () => {
    const review = reviewFrom({ ...raw, grammar: { band: 12, note: 'd' } }, 'Then he go home.');
    expect(review.fixes.map(({ from }) => from)).toEqual(['he go']);
    expect(review.scores.map(({ band }) => band)).toEqual([6, 6, 7, 9]);
  });
});
