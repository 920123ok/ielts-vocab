import type { Card } from '../types';
import { dayEnd, dayStart } from './day';
import type { Progress } from './schedule';

/** 其他卡都做完時，提前出現 20 分鐘內會到期的卡，不必乾等。 */
const LEARN_AHEAD_MS = 20 * 60_000;

export interface Queue {
  /** 今天剩下的卡，第一張就是下一張。 */
  cards: Card[];
  reviews: number;
  fresh: number;
  /** 積太多、今天先不做的複習。 */
  waiting: number;
  /** 今天做完後，最早什麼時候又有卡可做。 */
  nextDueAt: Date | null;
}

interface Input {
  cards: readonly Card[];
  progress: ReadonlyMap<string, Progress>;
  newLimit: number;
  /** 每天最多複習幾張，不含新字和當天重考。 */
  reviewLimit?: number;
  now: Date;
  /** 只複習這幾張；每日新字上限仍然算全部的卡。 */
  only?: ReadonlySet<string>;
  /** 有給時，複習和新字混在一起照這個順序；當天重考的仍然優先。 */
  rank?: (card: Card) => number;
}

const related = (a: Card, b: Card) => a.synonyms.includes(b.word) || b.synonyms.includes(a.word);

/** 自己加的、沒有標程度的字最先學，再從程度低的開始；意思相近的字同一天學容易混淆，有別的字可學時先跳過。 */
function pickFresh(candidates: Card[], today: Card[], count: number): Card[] {
  const picked: Card[] = [];
  const skipped: Card[] = [];
  for (const card of candidates.sort((a, b) => (a.band ?? 0) - (b.band ?? 0) || a.word.localeCompare(b.word, 'en'))) {
    if (picked.length >= count) break;
    (([...today, ...picked].some((other) => related(card, other))) ? skipped : picked).push(card);
  }
  return [...picked, ...skipped].slice(0, Math.max(0, count));
}

export function buildQueue({ cards, progress, newLimit, reviewLimit = Infinity, now, only, rank }: Input): Queue {
  const start = dayStart(now);
  const end = dayEnd(now);
  const learning: [Card, Date][] = [];
  const soon: [Card, Date][] = [];
  const reviews: [Card, Date][] = [];
  const unseen: Card[] = [];
  const introducedToday: Card[] = [];
  let nextDueAt: Date | null = null;
  let reviewedToday = 0;

  for (const card of cards) {
    const item = progress.get(card.id);
    if (item && item.introducedAt >= start) introducedToday.push(card);
    if (item && item.introducedAt < start && item.srs.lastReviewAt >= start) reviewedToday++;
    if (only && !only.has(card.id)) continue;
    if (!item) {
      unseen.push(card);
      continue;
    }
    const { state, dueAt } = item.srs;
    if (state === 'review' && dueAt < end) reviews.push([card, dueAt]);
    else if (state !== 'review' && dueAt <= now) learning.push([card, dueAt]);
    else if (state !== 'review' && dueAt.getTime() <= now.getTime() + LEARN_AHEAD_MS) soon.push([card, dueAt]);
    else if (!nextDueAt || dueAt < nextDueAt) nextDueAt = dueAt;
  }

  // 積太多時先做簡單的，新字也先停；模擬結果見 scripts/backlog.mjs。自己挑一組來複習時不設上限
  const allowance = only ? Infinity : Math.max(0, reviewLimit - reviewedToday);
  const waiting = Math.max(0, reviews.length - allowance);
  if (waiting > 0) {
    reviews.sort((a, b) => progress.get(a[0].id)!.srs.difficulty - progress.get(b[0].id)!.srs.difficulty);
    reviews.length = allowance;
    if (!nextDueAt || end < nextDueAt) nextDueAt = end;
  }

  // 還沒學的新卡明天會補上
  const leftover = unseen.length > Math.max(0, newLimit - introducedToday.length);
  if (leftover && newLimit > 0 && (!nextDueAt || end < nextDueAt)) nextDueAt = end;

  const byDue = (list: [Card, Date][]) => list.sort((a, b) => a[1].getTime() - b[1].getTime()).map(([card]) => card);
  const fresh = waiting > 0 ? [] : pickFresh(unseen, introducedToday, newLimit - introducedToday.length);
  const main = [...(waiting > 0 ? reviews.map(([card]) => card) : byDue(reviews)), ...fresh];
  if (rank) main.sort((a, b) => rank(a) - rank(b));
  return {
    cards: [...byDue(learning), ...main, ...byDue(soon)],
    reviews: learning.length + reviews.length + soon.length,
    fresh: fresh.length,
    waiting,
    nextDueAt,
  };
}
