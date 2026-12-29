import { getPrefs, type Buzz } from './prefs';

/** 按下去、答對、答錯、翻面、做完：震動和音效。 */
const SOUND = { tap: 'tap', flip: 'navigate', right: 'ready', wrong: 'error', done: 'success' } as const;
export type Feel = keyof typeof SOUND;

/** 震、停、震……的毫秒數。網頁調不了馬達的力道，靠長短和節奏做出不同手感。節奏參考 web-haptics（MIT）。 */
const BUZZ: Record<Buzz, Record<Feel, number[]>> = {
  crisp: { tap: [12], flip: [8, 60, 14], right: [18, 50, 30], wrong: [40, 50, 40], done: [20, 60, 20, 60, 50] },
  soft: { tap: [6], flip: [6, 80, 6], right: [8, 60, 14], wrong: [16, 70, 16], done: [8, 70, 10, 70, 18] },
  heavy: { tap: [30], flip: [25, 60, 35], right: [35, 60, 60], wrong: [80, 80, 50], done: [40, 60, 40, 60, 110] },
  bouncy: { tap: [8, 30, 8], flip: [10, 30, 14, 30, 8], right: [12, 40, 18, 35, 30], wrong: [40, 40, 40, 40, 40], done: [30, 60, 20, 45, 14, 30, 10, 20, 8, 80, 40] },
};

export function feel(kind: Feel): void {
  const { haptics, buzz, sounds, tone, volume } = getPrefs();
  // 只有安卓的瀏覽器能震動
  if (haptics) navigator.vibrate?.([...BUZZ[buzz][kind]]);
  if (sounds) void import('cuelume').then(({ play }) => play(SOUND[kind], { volume: volume / 100, theme: tone }), () => {});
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
