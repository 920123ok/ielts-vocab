import { describe, expect, it, vi } from 'vitest';
import { alignAnnotation, annotate, segments, unitAt, type RawAnnotation } from '../src/read/annotate';

const TEXT = 'A cat sat at a table. What was once dismissed as a costly experiment is now seen as cheap.';
const HARD = 'What was once dismissed as a costly experiment is now seen as cheap.';
const raw = (units: [string, string, boolean?][], hard: RawAnnotation['hard'] = []): RawAnnotation => ({
  units: units.map(([t, zh, key]) => `${key ? '*' : ''}${t}|${zh}`),
  hard,
});
const shown = (a: ReturnType<typeof alignAnnotation>) => a.units.map((u) => [TEXT.slice(u.start, u.end), u.zh]);

describe('alignAnnotation', () => {
  it('同一個字出現兩次時，依順序對到各自的位置', () => {
    const { units } = alignAnnotation(TEXT, raw([['A', '一隻'], ['cat', '貓'], ['sat', '坐'], ['at', '在'], ['a', '一張'], ['table', '桌子']]));
    expect(units.map((u) => u.start)).toEqual([0, 2, 6, 10, 13, 15]);
  });
  it('不會對到別的字裡面', () => {
    // 「at」不能對到 cat、sat 裡的 at
    expect(alignAnnotation(TEXT, raw([['at', '在']])).units[0]!.start).toBe(10);
  });
  it('原文沒有的字跳過，不影響後面', () => {
    expect(shown(alignAnnotation(TEXT, raw([['cat', '貓'], ['elephant', '大象'], ['dismissed as', '被當成', true]])))).toEqual([['cat', '貓'], ['dismissed as', '被當成']]);
  });
  it('大小寫和引號樣式不同也對得上，前後標點會去掉', () => {
    expect(shown(alignAnnotation(TEXT, raw([['what', '……的事物'], ['cheap.', '便宜的']])))).toEqual([['What', '……的事物'], ['cheap', '便宜的']]);
    const quoted = alignAnnotation('She didn’t go.', raw([["didn't", '沒有']]));
    expect(quoted.units).toMatchObject([{ start: 4, end: 10 }]);
  });
  it('讀出詞性，缺欄位或格式不對的單位跳過', () => {
    const { units } = alignAnnotation(TEXT, { units: ['cat|貓|n.', 'sat', '|坐', '* dismissed as | 被當成 | 片語 '], hard: [] });
    expect(units).toEqual([
      { start: 2, end: 5, zh: '貓', pos: 'n.', key: false },
      { start: 36, end: 48, zh: '被當成', pos: '片語', key: true },
    ]);
  });
  it('讀出難句等級，不認得的等級當成沒有標', () => {
    const levels = (level?: string) => alignAnnotation(TEXT, { units: [], hard: [{ s: HARD, zh: '譯文', parts: [], ...(level && { level }) }] }).hard[0]!.level;
    expect([levels('B2'), levels('C1'), levels('C2'), levels('A1'), levels()]).toEqual(['B2', 'C1', 'C2', undefined, undefined]);
  });
  it('難句對到整句的位置，對不上的難句丟掉', () => {
    const parts = [{ label: '主詞', en: 'What was once dismissed', note: '曾被輕視的事' }];
    const { hard } = alignAnnotation(TEXT, raw([], [{ s: HARD, zh: '譯文', parts }, { s: 'Not in the text at all.', zh: 'x', parts: [] }]));
    expect(hard).toEqual([{ start: 22, end: TEXT.length, zh: '譯文', parts }]);
  });
});

describe('segments', () => {
  const annotation = alignAnnotation(TEXT, raw([['cat', '貓'], ['dismissed as', '被當成', true]], [{ s: HARD, zh: '譯文', parts: [] }]));
  it('切開後接起來和原文相同，位置正確', () => {
    const list = segments(TEXT, annotation, { start: 2, end: 5 });
    expect(list.map((s) => s.text).join('')).toBe(TEXT);
    for (const s of list) expect(TEXT.slice(s.start, s.start + s.text.length)).toBe(s.text);
  });
  it('標出重點字、選到的字，難句結尾放標籤', () => {
    const list = segments(TEXT, annotation, { start: 2, end: 5 });
    expect(list.filter((s) => s.key).map((s) => s.text)).toEqual(['dismissed as']);
    expect(list.filter((s) => s.selected).map((s) => s.text)).toEqual(['cat']);
    expect(list.at(-1)!.hard).toBe(0);
    expect(list.filter((s) => s.hard !== undefined)).toHaveLength(1);
  });
  it('還沒註解時整段是一塊', () => expect(segments(TEXT, undefined, null)).toEqual([{ text: TEXT, start: 0, key: false, selected: false }]));
});

it('長段落分塊問，合併後位置對得回整段', async () => {
  const long = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} mentions the harbour again and again.`).join(' ');
  const fetch = vi.fn(async (_url: string, init: RequestInit) => {
    const asked = JSON.parse(init.body as string).contents[0].parts[0].text.match(/<段落>(.*)<\/段落>/)[1] as string;
    const units = [...asked.matchAll(/harbour/g)].map(() => '*harbour|港口|n.');
    return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ units, hard: [] }) }] } }] });
  });
  vi.stubGlobal('fetch', fetch);
  const { units } = await annotate({ access: { key: 'k', model: 'm' }, title: 't', before: '', text: long });
  vi.unstubAllGlobals();
  expect(fetch.mock.calls.length).toBeGreaterThan(1);
  expect(units).toHaveLength(40);
  expect(new Set(units.map((unit) => long.slice(unit.start, unit.end)))).toEqual(new Set(['harbour']));
});

it('unitAt 找到點到的片語', () => {
  const annotation = alignAnnotation(TEXT, raw([['dismissed as', '被當成']]));
  expect(unitAt(annotation, TEXT.indexOf('missed'))?.zh).toBe('被當成');
  expect(unitAt(annotation, 3)).toBeUndefined();
});
