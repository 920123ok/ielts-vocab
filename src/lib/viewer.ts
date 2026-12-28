import { useEffect, useState } from 'preact/hooks';
import type { Card } from '../types';

export interface Viewing {
  cards: readonly Card[];
  index: number;
}

let viewing: Viewing | null = null;
const listeners = new Set<() => void>();

/** 打開卡片；cards 是左右滑動時的範圍。 */
export function viewCard(cards: readonly Card[], index: number): void {
  viewing = { cards, index };
  listeners.forEach((fn) => fn());
}

export function closeViewer(): void {
  viewing = null;
  listeners.forEach((fn) => fn());
}

export function useViewing(): Viewing | null {
  const [value, setValue] = useState(viewing);
  useEffect(() => {
    const update = () => setValue(viewing);
    listeners.add(update);
    update();
    return () => void listeners.delete(update);
  }, []);
  return value;
}
