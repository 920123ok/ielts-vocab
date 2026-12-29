import type { Card } from '../types';

/** 兩個字的編輯距離；超過 max 就提早放棄，回傳 max + 1。 */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const substitute = previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1);
      row.push(Math.min(substitute, previous[j]! + 1, row[j - 1]! + 1));
    }
    if (Math.min(...row) > max) return max + 1;
    previous = row;
  }
  return previous[b.length]!;
}

/** 分數愈小愈相符；null 代表不相符。 */
function rank(card: Card, q: string): number | null {
  const word = card.word.toLowerCase();
  if (word === q) return 0;
  if (word.startsWith(q)) return 1;
  if (word.includes(q)) return 2;
  if (card.zh.includes(q)) return 3;
  if (card.synonyms.some((s) => s.toLowerCase().includes(q))) return 4;
  if (card.collocations.some((s) => s.toLowerCase().includes(q))) return 5;
  return null;
}

/** 搜尋單字、中文、同義詞和搭配詞。都找不到時，容許單字拼錯一兩個字母。 */
export function searchCards(cards: readonly Card[], query: string): Card[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...cards];
  const sorted = (score: (card: Card) => number | null) =>
    cards
      .map((card) => ({ card, score: score(card) }))
      .filter((hit): hit is { card: Card; score: number } => hit.score !== null)
      .sort((a, b) => a.score - b.score)
      .map((hit) => hit.card);

  const hits = sorted((card) => rank(card, q));
  if (hits.length > 0 || q.length < 4) return hits;
  const max = q.length >= 7 ? 2 : 1;
  return sorted((card) => {
    const distance = editDistance(q, card.word.toLowerCase(), max);
    return distance <= max ? distance : null;
  });
}
