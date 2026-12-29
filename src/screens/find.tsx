import { useEffect, useMemo, useState } from 'preact/hooks';
import { loadIndex, loadWordIndex } from '../library/fetch';
import type { LibraryEntry } from '../library/types';
import { articlesWith, type WordIndex } from '../library/word-index';
import { googleSearch, youglish, youtubeSearch } from '../lib/outside';
import { shuffled } from '../lib/shuffle';
import { openArticle } from '../lib/wanted';
import type { Card } from '../types';

const PICK = 3;
const SHOWN = 5;

/** 用這一組的單字找文章和影片。 */
function Results({ cards, topic }: { cards: readonly Card[]; topic: string }) {
  const words = useMemo(() => cards.filter((card) => !card.pattern).map((card) => card.word), [cards]);
  const [chosen, setChosen] = useState(() => shuffled(words).slice(0, PICK));
  const [data, setData] = useState<{ index: WordIndex; entries: Map<string, LibraryEntry> } | 'error'>();
  const [limit, setLimit] = useState(SHOWN);
  useEffect(() => {
    Promise.all([loadWordIndex(), loadIndex()]).then(
      ([index, { articles }]) => setData({ index, entries: new Map(articles.map((entry) => [entry.id, entry])) }),
      (error) => {
        console.error(error);
        setData('error');
      },
    );
  }, []);
  const matches = useMemo(() => {
    if (!data || data === 'error') return [];
    const same = new Set([...data.entries.values()].filter((entry) => entry.topic === topic).map(({ id }) => id));
    return articlesWith(data.index, words, same).flatMap(({ id, words: own }) => {
      const entry = data.entries.get(id);
      return entry ? [{ entry, own }] : [];
    });
  }, [data, words, topic]);

  return (
    <>
      <h3>文章庫裡用到最多字的</h3>
      {!data && <p class="gloss">尋找中</p>}
      {data === 'error' && <p class="problem" role="alert">拿不到文章清單。連上網路後再打開一次。</p>}
      {data && data !== 'error' && matches.length === 0 && <p class="gloss">文章庫裡還沒有用到這些字的文章。</p>}
      <ul class="entries">
        {matches.slice(0, limit).map(({ entry, own }) => (
          <li key={entry.id} class="entry">
            <button type="button" class="row" onClick={() => openArticle(entry.id)}>
              <span class="word" lang="en">{entry.title}</span>
              <span class="gloss">用到 {own.length} 個字：<span lang="en">{own.slice(0, 6).join(', ')}</span></span>
            </button>
          </li>
        ))}
      </ul>
      {matches.length > limit && <button type="button" class="more second" onClick={() => setLimit(limit + SHOWN)}>再列 {Math.min(SHOWN, matches.length - limit)} 篇</button>}

      <h3>到外面找</h3>
      <p class="chips" lang="en">{chosen.map((word) => <a key={word} href={youglish(word)} target="_blank" rel="noreferrer">{word}</a>)}</p>
      <p class="gloss">點單字，聽真人在影片裡怎麼說。下面兩個會用這幾個字一起找。</p>
      <div class="outside">
        <a class="button" href={youtubeSearch(chosen, topic)} target="_blank" rel="noreferrer">YouTube 影片</a>
        <a class="button plain" href={googleSearch(chosen, topic)} target="_blank" rel="noreferrer">Google 文章</a>
        {words.length > PICK && <button type="button" class="second" onClick={() => setChosen(shuffled(words.filter((word) => !chosen.includes(word))).slice(0, PICK))}>換幾個字</button>}
      </div>
    </>
  );
}

export function Find({ cards, topic }: { cards: readonly Card[]; topic: string }) {
  const [open, setOpen] = useState(false);
  return (
    <details class="find" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>找用到這些字的文章和影片</summary>
      {open && <Results cards={cards} topic={topic} />}
    </details>
  );
}
