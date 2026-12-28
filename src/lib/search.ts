import type { Card } from '../types';

/** 比對單字、中文釋義和同義詞，不分大小寫。單字開頭相符的排前面。 */
export function searchCards(cards: readonly Card[], query: string): Card[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...cards];
  const hits = cards.filter((card) =>
    [card.word, card.zh, ...card.synonyms].some((text) => text.toLowerCase().includes(q)),
  );
  const starts = (card: Card) => (card.word.toLowerCase().startsWith(q) ? 0 : 1);
  return hits.sort((a, b) => starts(a) - starts(b));
}
