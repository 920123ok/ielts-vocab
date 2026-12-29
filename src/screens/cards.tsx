import { useMemo, useState } from 'preact/hooks';
import { addPatterns, useLibrary } from '../db/library';
import { PATTERN_CARDS } from '../data/patterns';
import { searchCards } from '../lib/search';
import { viewCard } from '../lib/viewer';
import { Highlight } from './highlight';
import { SpeakButton } from './speak-button';

export function Cards() {
  const state = useLibrary();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'word' | 'pattern'>('word');
  const [problem, setProblem] = useState(false);
  const mine = useMemo(() => (state.status === 'ready' ? state.cards.filter((card) => !card.pattern === (kind === 'word')) : []), [state, kind]);
  const hits = useMemo(() => searchCards(mine, query), [mine, query]);
  const missing = state.status === 'ready' && kind === 'pattern' ? PATTERN_CARDS.filter(({ id }) => !mine.some((card) => card.id === id)) : [];

  return (
    <>
      <h1>卡片</h1>
      {state.status === 'loading' && <p class="lead">讀取中</p>}
      {state.status === 'error' && (
        <p class="lead" role="alert">讀不到這台裝置上的資料。請關掉其他開著單字簿的視窗，再重新開啟；無痕模式可能無法儲存。</p>
      )}
      {state.status === 'ready' && (
        <>
          <fieldset class="segmented" aria-label="卡片種類">
            {([['word', '單字'], ['pattern', '句型']] as const).map(([value, label]) => (
              <label key={value}><input type="radio" name="kind" class="hidden" checked={kind === value} onChange={() => setKind(value)} />{label}</label>
            ))}
          </fieldset>
          {missing.length > 0 && (
            <div class="offer">
              <p>{missing.length} 個雅思寫作句型。正面看中文補空格，翻開看用法，再照著寫一句。加入後會排進每日複習。</p>
              <button type="button" onClick={() => addPatterns(missing).then(() => setProblem(false), () => setProblem(true))}>加入 {missing.length} 張句型卡</button>
              {problem && <p class="problem" role="alert">沒有存下來，請再試一次。</p>}
            </div>
          )}
          {mine.length > 0 && <>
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
                  <SpeakButton text={card.pattern ? card.example : card.word} label={`播放 ${card.word}`} />
                  <button type="button" class="row" onClick={() => viewCard(hits, index)}>
                    <span class="word" lang="en"><Highlight text={card.word} query={query} /></span>
                    <span class="gloss"><Highlight text={card.zh} query={query} /></span>
                  </button>
                </li>
              ))}
            </ul>
          ) : query && (
            <p>找不到符合的卡片，換個字試試。</p>
          )}
          </>}
        </>
      )}
    </>
  );
}
