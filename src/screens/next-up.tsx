import { useEffect, useState } from 'preact/hooks';
import type { ReadyLibrary } from '../db/library';
import { loadIndex, loadWordIndex } from '../library/fetch';
import { articlesWith } from '../library/word-index';
import { openArticle, openShelf } from '../lib/wanted';
import { listVideos, type Video } from '../listen/videos';
import { findArticle } from '../read/shelf';
import { dayStart } from '../study/day';

interface Pick {
  id: string;
  title: string;
  words: string[];
}

/** 今天複習過的字用得最多、還沒讀完的一篇文章。 */
async function pickArticle({ db, cards, progress }: ReadyLibrary): Promise<Pick | undefined> {
  const today = dayStart(new Date());
  const words = cards.filter((card) => !card.pattern && progress.get(card.id) && progress.get(card.id)!.srs.lastReviewAt >= today).map(({ word }) => word);
  if (words.length === 0) return undefined;
  const [index, { articles }] = await Promise.all([loadWordIndex(), loadIndex()]);
  for (const { id, words: own } of articlesWith(index, words)) {
    const entry = articles.find((one) => one.id === id);
    if (entry && !(await findArticle(db, id))?.finished) return { id, title: entry.title, words: own };
  }
  return undefined;
}

/** 單字卡做完以後，帶去讀、聽、寫。 */
export function NextUp({ library }: { library: ReadyLibrary }) {
  const [article, setArticle] = useState<Pick>();
  const [video, setVideo] = useState<Video>();
  useEffect(() => {
    pickArticle(library).then(setArticle, console.error); // 沒網路就帶去文章庫自己挑
    listVideos(library.db).then((videos) => setVideo(videos.find(({ line, lines }) => line < lines.length - 1)), console.error);
  }, []);
  return (
    <nav class="next-up" aria-label="接著練">
      <button type="button" class="row" onClick={() => (article ? openArticle(article.id) : openShelf('library'))}>
        <b>讀</b>
        <span>
          {article ? <span lang="en">{article.title}</span> : '挑一篇文章'}
          <small>{article ? <>用到今天的 <span lang="en">{article.words.slice(0, 3).join(', ')}</span></> : '在文章裡再遇到這些字'}</small>
        </span>
      </button>
      <button type="button" class="row" onClick={() => openShelf('videos')}>
        <b>聽</b>
        <span>
          {video ? <span lang="en">{video.title}</span> : '聽一段影片'}
          <small>{video ? `上次聽到第 ${video.line + 1} 句，共 ${video.lines.length} 句` : '一句一句重聽、聽寫'}</small>
        </span>
      </button>
      <button type="button" class="row" onClick={() => openShelf('essays')}>
        <b>寫</b>
        <span>寫一篇作文<small>把今天的字用進去</small></span>
      </button>
    </nav>
  );
}
