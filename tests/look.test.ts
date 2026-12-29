import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { autoDark, clockLabel, DEFAULT_LOOK, MARKERS, nextMode, readLook, skyHours, THEMES } from '../src/lib/look';

it('外觀設定：認得的照用，缺的或不認得的換回預設', () => {
  expect(readLook(undefined)).toEqual(DEFAULT_LOOK);
  expect(readLook({ theme: 'night', layout: 'press', marker: '已刪除' })).toEqual({ ...DEFAULT_LOOK, theme: 'night', layout: 'press' });
});

it('開關燈三段：第一下一定看得到變化，第三下回到自動', () => {
  expect([nextMode('system', true), nextMode('light', true), nextMode('dark', true)]).toEqual(['light', 'dark', 'system']);
  expect([nextMode('system', false), nextMode('dark', false), nextMode('light', false)]).toEqual(['dark', 'light', 'system']);
});

it('照時間開關燈：關燈可以過午夜', () => {
  const look = { auto: 'clock' as const, on: 6 * 60, off: 25 * 60 };
  const at = (hour: number, minute = 0) => autoDark(look, new Date(2026, 0, 5, hour, minute));
  expect([at(5, 59), at(6), at(23), at(0, 59), at(1), at(3, 59)]).toEqual([true, false, false, false, true, true]);
  expect([6 * 60, 12 * 60, 23 * 60 + 30, 24 * 60, 25 * 60].map(clockLabel)).toEqual(['早上 6 點', '中午 12 點', '晚上 11 點半', '凌晨 12 點', '凌晨 1 點']);
  expect(readLook({ auto: 'clock', on: 480, off: 1200 })).toMatchObject({ auto: 'clock', on: 480, off: 1200 });
  expect(readLook({ on: 1200, off: 480 })).toMatchObject({ on: DEFAULT_LOOK.on, off: DEFAULT_LOOK.off });
});

it('太陽和月亮照鐘點走，拉把手時跟著走，太陽不會被把手切到', () => {
  const day = { on: 360, off: 1380 };
  expect(skyHours(day, 14 * 60)).toMatchObject({ sun: 14, time: 14 });
  expect(skyHours(day, 14 * 60, 19 * 60)).toMatchObject({ sun: 19, time: 19 });
  expect([skyHours(day, 6 * 60).sun, skyHours(day, 23 * 60).sun]).toEqual([7.5, 21.5]);
  // 月亮從傍晚到清晨一路往右，留在暗的那一段；過午夜的時間 4 點和 28 點是同一刻
  const moon = (hour: number) => skyHours(day, hour * 60).moon;
  expect(moon(18)).toBe(24.25);
  expect(moon(22)).toBeLessThan(moon(27));
  expect(moon(28)).toBe(moon(4));
  expect(moon(6)).toBe(27.5);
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
  const mix = (one: string, two: string, share: number) => `#${[1, 3, 5].map((at) => Math.round(parseInt(one.slice(at, at + 2), 16) * share + parseInt(two.slice(at, at + 2), 16) * (1 - share)).toString(16).padStart(2, '0')).join('')}`;
  const water = mix(look.accent!, look.paper!, 0.17);
  check(look.ink!, water, '水筆');
  if (contrast(water, look.paper!) < 1.12) low.push('水筆跟底色分不出來');
  for (const marker of MARKERS.filter(({ id }) => id !== 'water')) check(look.ink!, marker.id === 'auto' ? look.marker! : colours(`[data-marker='${marker.id}']`, side).marker!, `螢光筆 ${marker.id}`);
  expect(low).toEqual([]);
});
