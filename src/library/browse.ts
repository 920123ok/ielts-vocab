import type { Tier } from './difficulty';
import type { LibraryEntry } from './types';

export interface Browse {
  tier: Tier;
  /** 空字串是全部主題。 */
  topic: string;
  zhOnly: boolean;
  order: 'new' | 'easy';
}

export function pick(articles: readonly LibraryEntry[], { tier, topic, zhOnly, order }: Browse): LibraryEntry[] {
  return articles
    .filter((entry) => entry.tier === tier && (!topic || entry.topic === topic) && (!zhOnly || entry.zh))
    .sort((a, b) => (order === 'easy' ? a.score - b.score : b.added.localeCompare(a.added) || b.date.localeCompare(a.date)));
}
