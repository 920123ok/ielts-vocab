export type SwipeResult = 'next' | 'previous' | 'stay';

/** 往左滑是下一張。距離夠遠，或距離短但速度夠快，都算換張。 */
export function resolveSwipe(dx: number, elapsedMs: number, width: number): SwipeResult {
  const far = Math.abs(dx) > width * 0.25;
  const quick = Math.abs(dx) > 30 && Math.abs(dx) / Math.max(elapsedMs, 1) > 0.5;
  if (!far && !quick) return 'stay';
  return dx < 0 ? 'next' : 'previous';
}
