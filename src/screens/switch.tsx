import type { ComponentChildren } from 'preact';

/** 只有開和關兩種選擇的，一律用撥鈕。 */
export function Switch({ on, onFlip, children }: { on: boolean; onFlip: (on: boolean) => void; children: ComponentChildren }) {
  return (
    <label class="switch">
      <input type="checkbox" role="switch" checked={on} onChange={(event) => onFlip(event.currentTarget.checked)} />
      <span>{children}</span>
    </label>
  );
}
