import { useMemo, useState } from 'preact/hooks';
import { useLibrary } from '../db/library';
import { searchCards } from '../lib/search';
import { viewCard } from '../lib/viewer';
import { Highlight } from './highlight';
import { SpeakButton } from './speak-button';

export function Cards() {
  const state = useLibrary();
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
            <ul class="entries">
              {hits.map((card, index) => (
                <li key={card.id} class="entry">
                  <SpeakButton text={card.word} label={`播放 ${card.word}`} />
                  <button type="button" class="row" onClick={() => viewCard(hits, index)}>
                    <span class="word" lang="en"><Highlight text={card.word} query={query} /></span>
                    <span class="gloss"><Highlight text={card.zh} query={query} /></span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>找不到符合的卡片，換個字試試。</p>
          )}
        </>
      )}
    </>
  );
}
