import { describe, expect, it } from 'vitest';
import { grade, problem } from '../../scripts/library/grade';
import type { Raw } from '../../scripts/library/source';
import { topicOf } from '../../scripts/library/topics';

const PARAGRAPH = 'The river gives water to many farms in the valley. People grow rice and fruit there, and they sell the food in the town. When the rain is late, the farmers have to walk a long way to find water for their animals.';
const raw = (change: Partial<Raw> = {}): Raw => ({
  title: 'Water for the valley',
  authors: 'Ann Lee',
  date: '2022-03-04',
  url: 'https://example.org/water',
  blocks: Array.from({ length: 6 }, () => ({ kind: 'text' as const, text: PARAGRAPH })),
  glossary: [],
  ...change,
});

describe('品質檢查', () => {
  const text = (value: string) => ({ kind: 'text' as const, text: value });

  it('正常的文章沒有問題', () => expect(problem(raw())).toBeNull());

  it.each([
    ['少了作者', raw({ authors: '' })],
    ['少了日期', raw({ date: '' })],
    ['太短', raw({ blocks: [text(PARAGRAPH), text(PARAGRAPH), text(PARAGRAPH)] })],
    ['太長', raw({ blocks: Array.from({ length: 70 }, () => text(PARAGRAPH)) })],
    ['亂碼', raw({ blocks: [...raw().blocks, text('It isnâ€™t clear what the team found in the river last year.')] })],
    ['字黏在一起', raw({ blocks: [...raw().blocks, text('Wecarriedoutthisstudyinthevalley and foundthatthewaterisgettingwarmer every year in all of the farms.')] })],
    ['段落殘缺', raw({ blocks: [...raw().blocks, ...Array.from({ length: 4 }, () => text('electric current = More copper ions and some of the'))] })],
  ])('%s', (reason, article) => expect(problem(article)).toBe(reason));
});

describe('主題', () => {
  it.each([
    ['環境', 'Why coral reefs need cooler seas', 'The ocean is getting warmer. Fish and coral cannot move fast enough when the climate changes.'],
    ['健康', 'How sleep protects your heart', 'Doctors asked patients about sleep and disease. Good sleep keeps the heart and the brain healthy.'],
    ['教育', 'Ask a teacher: since or for?', 'Students often ask about grammar. Our teacher explains both words with examples from class.'],
    ['經濟', 'Small shops want lower taxes', 'Business owners say trade is slow. Prices went up and the bank will not lend them money.'],
    ['科技', 'A robot that learns to walk', 'Engineers built a robot with a new battery. The computer inside it uses artificial intelligence.'],
    ['社會', 'Women ask for equal rights', 'The government wrote a new law after protests. Refugees and women asked the court to protect their rights.'],
    ['文化', 'The song at the end of the film', 'The musician wrote a song for the film. Museums and festivals keep the tradition alive.'],
  ])('%s：%s', (topic, title, body) => expect(topicOf(title, body)).toBe(topic));

  it('來源的分類優先於內文', () => {
    expect(topicOf('Tired of the same old thing?', 'My doctor says I need sleep.', 'Words and Their Stories')).toBe('文化');
    expect(topicOf('Steering cell division', 'Companies of cells trade places in the market.', 'Cell Biology')).toBe('健康');
    expect(topicOf('In, on and at', 'We meet at the hospital on Monday.', 'Everyday Grammar')).toBe('教育');
  });
});

describe('分級', () => {
  it('變成文章庫的一篇，附上主題、級別和字數', () => {
    const result = grade('sjk', 'sjk-1', raw(), '2026-12-29');
    expect(result).toMatchObject({ id: 'sjk-1', source: 'sjk', added: '2026-12-29', topic: '環境', tier: 1, words: 258 });
    expect(result).not.toHaveProperty('zh');
    expect(result).not.toHaveProperty('hint');
  });

  it('大部分段落有中文才算有中文', () => {
    const blocks = raw().blocks.map((block, index) => (index < 5 ? { ...block, zh: '河水。' } : block));
    expect(grade('fym', 'fym-1', raw({ blocks }), '2026-12-29')).toMatchObject({ zh: true });
    const few = raw().blocks.map((block, index) => (index < 2 ? { ...block, zh: '河水。' } : block));
    expect(grade('fym', 'fym-1', raw({ blocks: few }), '2026-12-29')).not.toHaveProperty('zh');
  });

  it('有問題的丟出原因', () => expect(() => grade('sjk', 'sjk-1', raw({ authors: '' }), '2026-12-29')).toThrow('少了作者'));
});
