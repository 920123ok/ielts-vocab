import { linkOf } from '../lib/chains';
import { pictureOf } from '../lib/pics';
import type { Card } from '../types';
import { checkRoot, makeCard } from './annotate';
import type { Access } from './gemini';

/** 自己加的卡還缺東西：釋義、例句，或還沒查過字根。 */
export const isRough = (card: Card): boolean =>
  !card.pattern && card.id.startsWith('my-') && (!card.en || !card.example || (card.root === undefined && !linkOf(card.word)));

/** 只補空的欄位，自己寫好的不動。 */
export function fill(card: Card, made: Omit<Card, 'id'>): Card {
  const keep = Object.fromEntries(Object.entries(card).filter(([, value]) => value !== '' && value !== null && !(Array.isArray(value) && value.length === 0)));
  // 例句和翻譯要成對
  if (card.example && !card.exampleZh) keep.exampleZh = made.exampleZh;
  return { ...made, ...keep, id: card.id, word: card.word, zh: card.zh || made.zh, root: checkRoot(card.word, made.root ?? undefined) };
}

export async function complete(access: Access, card: Card, used: ReadonlySet<string>): Promise<Card> {
  const made = await makeCard(access, card.word, card.example, used, card.zh);
  if (pictureOf(card)) delete made.pic;
  return fill(card, made);
}
