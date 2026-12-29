import { getPrefs } from './prefs';

/** 按下去、答對、答錯、翻面、做完：震動和音效。 */
const FEEL = {
  tap: { buzz: [12], sound: 'tap' },
  flip: { buzz: [8, 60, 14], sound: 'navigate' },
  right: { buzz: [18, 50, 30], sound: 'ready' },
  wrong: { buzz: [40, 50, 40], sound: 'error' },
  done: { buzz: [20, 60, 20, 60, 50], sound: 'success' },
} as const;
export type Feel = keyof typeof FEEL;

export function feel(kind: Feel): void {
  const { haptics, sounds } = getPrefs();
  // 只有安卓的瀏覽器能震動
  if (haptics) navigator.vibrate?.([...FEEL[kind].buzz]);
  if (sounds) void import('cuelume').then(({ play }) => play(FEEL[kind].sound, { volume: 0.5 }), () => {});
}

/** 每顆按鈕都有輕輕一下；答題的按鈕緊接著給自己的回饋，會蓋過這一下。 */
export function feelTaps(): void {
  document.addEventListener('click', (event) => {
    const target = (event.target as Element).closest?.('button, a, summary, label');
    if (target && !target.closest('[data-feel="own"]')) feel('tap');
  }, { capture: true, passive: true });
}

/** 不要動畫：系統要求，或自己在設定關掉。 */
export const still = (): boolean => getPrefs().look.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 從按鈕的位置爆開一小把紙花；沒有指定位置就從畫面下方噴滿。 */
export async function burst(box?: DOMRect): Promise<void> {
  if (still()) return;
  const { default: confetti } = await import('canvas-confetti');
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti';
  canvas.setAttribute('aria-hidden', 'true');
  // 對話框蓋在最上層，紙花要放進去才看得到
  ([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body).append(canvas);
  const style = getComputedStyle(document.documentElement);
  const colour = document.createElement('canvas').getContext('2d')!;
  // 主題顏色寫成 light-dark()，先換成一般的色碼
  const colors = ['--accent', '--marker', '--hard', '--b2'].map((name) => {
    canvas.style.color = `var(${name})`;
    colour.fillStyle = getComputedStyle(canvas).color || style.color;
    return String(colour.fillStyle);
  });
  const shoot = confetti.create(canvas, { resize: true });
  await (box
    ? shoot({ particleCount: 18, spread: 70, startVelocity: 16, gravity: 1.1, scalar: 0.7, ticks: 45, colors, origin: { x: (box.x + box.width / 2) / innerWidth, y: box.y / innerHeight } })
    : shoot({ particleCount: 90, spread: 100, startVelocity: 42, ticks: 130, colors, origin: { y: 0.75 } }));
  canvas.remove();
}
