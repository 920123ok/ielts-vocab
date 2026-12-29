import type { Card } from '../types';
import { createStore } from './store';

export interface Viewing {
  cards: readonly Card[];
  index: number;
}

const viewing = createStore<Viewing | null>(null);

/** 打開卡片；cards 是左右滑動時的範圍。 */
export const viewCard = (cards: readonly Card[], index: number) => viewing.set({ cards, index });
export const closeViewer = () => viewing.set(null);
export const useViewing = viewing.use;
