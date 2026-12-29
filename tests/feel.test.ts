import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const vibrate = vi.fn();
const store = new Map<string, string>();
beforeEach(() => {
  vi.resetModules();
  store.clear();
  vibrate.mockClear();
  vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value) });
  vi.stubGlobal('navigator', { vibrate });
});
afterEach(() => vi.unstubAllGlobals());

it('每種回饋的震動不一樣；關掉震動就不震', async () => {
  const { feel } = await import('../src/lib/feel');
  const { setPrefs } = await import('../src/lib/prefs');
  feel('tap');
  feel('right');
  feel('wrong');
  expect(new Set(vibrate.mock.calls.map(([pattern]) => JSON.stringify(pattern))).size).toBe(3);
  setPrefs({ haptics: false });
  feel('tap');
  expect(vibrate).toHaveBeenCalledTimes(3);
});

it('裝置不能震動也不會出錯', async () => {
  vi.stubGlobal('navigator', {});
  const { feel } = await import('../src/lib/feel');
  expect(() => feel('right')).not.toThrow();
});

it('換一種震動手感，同一個動作的節奏就不同', async () => {
  const { feel } = await import('../src/lib/feel');
  const { setPrefs } = await import('../src/lib/prefs');
  for (const buzz of ['crisp', 'soft', 'heavy', 'bouncy'] as const) {
    setPrefs({ buzz });
    feel('done');
  }
  expect(new Set(vibrate.mock.calls.map(([pattern]) => JSON.stringify(pattern))).size).toBe(4);
});
