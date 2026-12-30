import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ReadyLibrary } from '../db/library';
import { isKnown } from '../lib/pick';
import { viewCard } from '../lib/viewer';
import { TOPICS, type Card } from '../types';

const OTHER = '其他';
/** 撐得過幾天就放大一級。 */
const STRONGER = [60, 180];

/** 自己的字典：長期記住的字，按主題排成一面字牆，記得越牢越大。 */
export function WordBook({ library: { cards, progress, scheduler }, onClose }: { library: ReadyLibrary; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => dialog.current?.showModal(), []);
  // 分類要用到整份字表，打開才下載
  const [topicsOf, setTopicsOf] = useState<((card: Card) => string[]) | null>(null);
  useEffect(() => void import('../lib/groups').then((module) => setTopicsOf(() => module.topicsOf), console.error), []);

  const known = useMemo(() => cards.filter(({ id, pattern }) => !pattern && isKnown(progress.get(id), scheduler.memoryDays)), [cards, progress]);
  const chapters = useMemo(() => {
    const byTopic = new Map<string, Card[]>();
    for (const card of known.toSorted((a, b) => a.word.localeCompare(b.word))) {
      const topic = topicsOf?.(card)[0] ?? OTHER;
      byTopic.set(topic, [...(byTopic.get(topic) ?? []), card]);
    }
    const order = [...TOPICS, OTHER] as string[];
    return [...byTopic].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
  }, [known, topicsOf]);
  const strength = ({ id }: Card) => STRONGER.filter((days) => scheduler.memoryDays(progress.get(id)!) >= days).length;

  return (
    <dialog ref={dialog} class="book" aria-label="我的字典" onClose={onClose}>
      <header>
        <h2>我的字典</h2>
        <button type="button" class="quiet" onClick={() => dialog.current?.close()}>關閉</button>
      </header>
      <div>
        <p class="big"><mark>{known.length}</mark> 字</p>
        {topicsOf && chapters.map(([topic, words]) => (
          <section key={topic} aria-label={topic}>
            <h3>{topic}<small>{words.length}</small></h3>
            <p lang="en">
              {words.map((card, index) => <button key={card.id} type="button" data-strength={strength(card)} onClick={() => viewCard(words, index)}>{card.word}</button>)}
            </p>
          </section>
        ))}
      </div>
    </dialog>
  );
}
