import { useEffect, useState } from 'preact/hooks';
import { KAI } from '../data/kai';
import type { ReadyLibrary } from '../db/library';
import { loadIndex, loadWordIndex } from '../library/fetch';
import { articlesWith } from '../library/word-index';
import { openArticle, openShelf } from '../lib/wanted';
import { findArticle } from '../read/shelf';
import { dayStart } from '../study/day';

/** 今天複習過的字用得最多、還沒讀完的一篇文章。 */
async function pickArticle({ db, cards, progress }: ReadyLibrary): Promise<string | undefined> {
  const today = dayStart(new Date());
  const words = cards.filter((card) => !card.pattern && progress.get(card.id) && progress.get(card.id)!.srs.lastReviewAt >= today).map(({ word }) => word);
  if (words.length === 0) return undefined;
  const [index, { articles }] = await Promise.all([loadWordIndex(), loadIndex()]);
  const listed = new Set(articles.map(({ id }) => id));
  for (const { id } of articlesWith(index, words)) {
    if (listed.has(id) && !(await findArticle(db, id))?.finished) return id;
  }
  return undefined;
}

/** 單字卡做完以後，帶去讀、聽、寫。讀會直接打開用到今天那些字的文章。 */
export function NextUp({ library }: { library: ReadyLibrary }) {
  const [article, setArticle] = useState<string>();
  useEffect(() => void pickArticle(library).then(setArticle, console.error), []); // 沒網路就到文章庫自己挑
  const ways = [
    { id: 'read', label: '讀', go: () => (article ? openArticle(article) : openShelf('library')) },
    { id: 'listen', label: '聽', go: () => openShelf('videos') },
    { id: 'write', label: '寫', go: () => openShelf('essays') },
  ] as const;
  return (
    <div class="next-up" role="group" aria-label="練習">
      <p aria-hidden="true">練習</p>
      {ways.map(({ id, label, go }) => (
        <button key={id} type="button" data-way={id} aria-label={label} onClick={go}>
          <svg viewBox="0 0 100 100" aria-hidden="true"><path d={KAI[id]} /></svg>
        </button>
      ))}
    </div>
  );
}
