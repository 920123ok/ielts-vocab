import { useEffect, useMemo, useState } from 'preact/hooks';
import { addPatterns, useLibrary } from '../db/library';
import { PATTERN_CARDS } from '../data/patterns';
import { EVERYTHING, MASTERY, type Mastery, type Pick } from '../lib/pick';
import { useNow } from '../lib/now';
import { setPrefs, usePrefs } from '../lib/prefs';
import { shuffled } from '../lib/shuffle';
import { searchCards } from '../lib/search';
import { viewCard } from '../lib/viewer';
import { buildQueue } from '../study/queue';
import { CompleteAll } from './chain-lazy';
import { Find } from './find';
import { Highlight } from './highlight';
import { Review } from './review';
import { SpeakButton } from './speak-button';

const FILTERS: { key: keyof Pick; name: string; show: (value: string) => string }[] = [
  { key: 'mastery', name: '熟悉度', show: (value) => MASTERY[value as Mastery] },
  { key: 'topic', name: '主題', show: (value) => value },
  { key: 'band', name: '程度', show: (value) => (/^\d/.test(value) ? `Band ${value}` : value) },
  { key: 'from', name: '來源', show: (value) => value },
];

export function Cards() {
  const state = useLibrary();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'word' | 'pattern'>('word');
  const [problem, setProblem] = useState(false);
  const mine = useMemo(() => (state.status === 'ready' ? state.cards.filter((card) => !card.pattern === (kind === 'word')) : []), [state, kind]);
  // 分類要用到整份字表，打開這頁才下載
  const [sorter, setSorter] = useState<typeof import('../lib/groups') | null>(null);
  useEffect(() => void import('../lib/groups').then((module) => setSorter(module)), []);
  const [pick, setPick] = useState(EVERYTHING);
  const [reviewing, setReviewing] = useState<ReadonlySet<string> | null>(null);
  const { newLimit, shuffle } = usePrefs();
  const now = useNow();
  const groups = useMemo(() => (sorter && state.status === 'ready' ? sorter.groupsIn(mine, state.progress, state.scheduler.memoryDays) : null), [sorter, state, mine]);
  const topics = useMemo(() => {
    if (!sorter || !groups || state.status !== 'ready') return [];
    const learned = new Map(sorter.groupsIn(mine.filter(({ id }) => state.progress.has(id)), state.progress, state.scheduler.memoryDays).topic);
    return groups.topic.map(([topic, count]) => ({ topic, count, learned: learned.get(topic) ?? 0 }));
  }, [sorter, groups, state, mine]);
  const picked = Object.values(pick).some(Boolean);
  const group = useMemo(() => (sorter && state.status === 'ready' && picked ? mine.filter((card) => sorter.inGroup(card, pick, state.progress, state.scheduler.memoryDays)) : mine), [sorter, state, mine, pick, picked]);
  const hits = useMemo(() => searchCards(group, query), [group, query]);
  const only = useMemo(() => new Set(group.map(({ id }) => id)), [group]);
  const todo = state.status === 'ready' && picked ? buildQueue({ cards: state.cards, progress: state.progress, newLimit, now, only }).cards.length : 0;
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
              <label key={value}><input type="radio" name="kind" class="hidden" checked={kind === value} onChange={() => {
                setKind(value);
                setPick(EVERYTHING);
              }} />{label}</label>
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
          {sorter && kind === 'word' && !picked && !query && topics.length > 1 && (
            <ul class="decks" aria-label="主題進度">
              {topics.map(({ topic, count, learned }) => (
                <li key={topic}>
                  <button type="button" onClick={() => setPick({ ...EVERYTHING, topic })}>
                    <span>{topic}</span>
                    <progress aria-label="學過的" value={learned} max={count} />
                    <small>{learned} / {count}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div class="filters">
            {groups && FILTERS.filter(({ key }) => groups[key].length > 1 || pick[key]).map(({ key, name, show }) => (
              <select key={key} aria-label={name} value={pick[key]} data-on={pick[key] !== ''} onChange={(event) => setPick({ ...pick, [key]: event.currentTarget.value })}>
                <option value="">{name}</option>
                {groups[key].map(([value, count]) => <option key={value} value={value}>{show(value)}（{count}）</option>)}
              </select>
            ))}
            {picked && <button type="button" class="quiet" onClick={() => setPick(EVERYTHING)}>清除</button>}
          </div>
          {kind === 'word' && !picked && !query && <CompleteAll cards={mine} />}
          {picked && group.length > 0 && (
            <div class="group">
              {todo > 0 ? <button type="button" onClick={() => setReviewing(only)}>複習這一組（{todo} 張）</button> : <p class="gloss">這一組今天沒有要複習的卡。</p>}
              <button type="button" class="second" onClick={() => viewCard(shuffle ? shuffled(group) : group, 0)}>整組翻一遍</button>
              <label class="switch">
                <input type="checkbox" role="switch" checked={shuffle} onChange={(event) => setPrefs({ shuffle: event.currentTarget.checked })} />
                打亂順序
              </label>
            </div>
          )}
          {picked && kind === 'word' && group.length > 0 && <Find key={Object.values(pick).join()} cards={group} topic={pick.topic} />}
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
          ) : (query || picked) && (
            <p>找不到符合的卡片，換個字試試。</p>
          )}
          </>}
          {reviewing && <Review library={state} only={reviewing} onClose={() => setReviewing(null)} />}
        </>
      )}
    </>
  );
}
