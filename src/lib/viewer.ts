import type { Card } from '../types';
import { createStore } from './store';

export interface Viewing {
  cards: readonly Card[];
  index: number;
  /** 一打開就翻到答案那面。 */
  open?: boolean;
}

const viewing = createStore<Viewing | null>(null);

/** 直接看一張剛做好的卡，翻到答案那面。 */
export const showCard = (card: Card) => viewing.set({ cards: [card], index: 0, open: true });
/** 打開卡片；cards 是左右滑動時的範圍。 */
export const viewCard = (cards: readonly Card[], index: number) => viewing.set({ cards, index });
export const closeViewer = () => viewing.set(null);
export const useViewing = viewing.use;
