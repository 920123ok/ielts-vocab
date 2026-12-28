import { useMemo, useState } from 'preact/hooks';
import { useCards } from '../db/use-cards';
import { searchCards } from '../lib/search';
import type { Card } from '../types';
import { SpeakButton } from './speak-button';

function Entry({ card }: { card: Card }) {
  return (
    <li class="entry">
      <SpeakButton text={card.word} label={`播放 ${card.word}`} />
      <details>
        <summary>
          <span class="word" lang="en">{card.word}</span>
          <span class="gloss">{card.zh}</span>
        </summary>
        <p class="meta">
          <span lang="en">{card.ipa}</span> <span lang="en">{card.pos}</span> Band {card.band} {card.topics.join('、')}
        </p>
        <p lang="en">{card.en}</p>
        <div class="example">
          <div>
            <p lang="en">{card.example}</p>
            <p class="translation">{card.exampleZh}</p>
          </div>
          <SpeakButton text={card.example} label="播放例句" />
        </div>
        <dl>
          <dt>搭配詞</dt>
          <dd lang="en">{card.collocations.join(', ')}</dd>
          <dt>同義詞</dt>
          <dd lang="en">{card.synonyms.join(', ')}</dd>
        </dl>
      </details>
    </li>
  );
}

export function Cards() {
  const state = useCards();
  const [query, setQuery] = useState('');
  const hits = useMemo(() => (state.status === 'ready' ? searchCards(state.cards, query) : []), [state, query]);

  return (
    <>
      <h1>卡片</h1>
      {state.status === 'loading' && <p class="lead">讀取中</p>}
      {state.status === 'error' && (
        <p class="lead" role="alert">讀不到這台裝置上的資料。請關掉其他開著單字簿的視窗，再重新開啟；無痕模式可能無法儲存。</p>
      )}
      {state.status === 'ready' && (
        <>
          <input
            type="search"
            aria-label="搜尋卡片"
            placeholder="搜尋英文、中文或同義詞"
            autocapitalize="off"
            autocomplete="off"
            value={query}
            onInput={(event) => setQuery(event.currentTarget.value)}
          />
          <p class="count" role="status">{hits.length} 張</p>
          {hits.length > 0 ? (
            <ul class="entries">{hits.map((card) => <Entry key={card.id} card={card} />)}</ul>
          ) : (
            <p>找不到符合的卡片，換個字試試。</p>
          )}
        </>
      )}
    </>
  );
}
