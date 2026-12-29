import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEFAULT_LOOK, MARKERS, nextMode, readLook, THEMES } from '../src/lib/look';

it('外觀設定：認得的照用，缺的或不認得的換回預設', () => {
  expect(readLook(undefined)).toEqual(DEFAULT_LOOK);
  expect(readLook({ theme: 'night', layout: 'press', marker: '已刪除' })).toEqual({ ...DEFAULT_LOOK, theme: 'night', layout: 'press' });
});

it('開關燈三段：第一下一定看得到變化，第三下回到自動', () => {
  expect([nextMode('system', true), nextMode('light', true), nextMode('dark', true)]).toEqual(['light', 'dark', 'system']);
  expect([nextMode('system', false), nextMode('dark', false), nextMode('light', false)]).toEqual(['dark', 'light', 'system']);
});

const css = readFileSync('src/styles.css', 'utf8');
/** 某個選擇器裡的顏色變數；light-dark() 取其中一邊。 */
function colours(selector: string, side: 0 | 1): Record<string, string> {
  const block = css.slice(css.indexOf(`${selector} {`)).split('}')[0]!;
  return Object.fromEntries([...block.matchAll(/--([\w-]+): (?:light-dark\((#\w+), (#\w+)\)|(#\w+))/g)].map((match) => [match[1]!, match[4] ?? match[2 + side]!]));
}
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high! + 0.05) / (low! + 0.05);
}

it.each(THEMES.flatMap(({ id }) => ([0, 1] as const).map((side) => [id, side ? '暗' : '亮', side] as const)))('%s（%s）的字都看得清楚', (id, _, side) => {
  const look = { ...colours(':root', side), ...(id === 'magazine' ? {} : colours(`[data-theme='${id}']`, side)) };
  const low: string[] = [];
  const check = (text: string, back: string, name: string) => contrast(text, back) < 4.5 && low.push(`${name} ${contrast(text, back).toFixed(2)}`);
  for (const name of ['ink', 'muted', 'accent', 'hard', 'b2', 'c1']) check(look[name]!, look.paper!, name);
  check(look['on-accent']!, look.accent!, 'on-accent');
  check(look['on-button']!, look.button!, 'on-button');
  for (const name of ['sheet-accent', 'sheet-muted']) check(look[name]!, look.sheet!, name);
  for (const marker of MARKERS) check(look.ink!, marker.id === 'auto' ? look.marker! : colours(`[data-marker='${marker.id}']`, side).marker!, `螢光筆 ${marker.id}`);
  expect(low).toEqual([]);
});
