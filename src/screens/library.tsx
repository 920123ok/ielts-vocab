import { useEffect, useMemo, useState } from 'preact/hooks';
import type { ReadyLibrary } from '../db/library';
import { pick } from '../library/browse';
import type { Tier } from '../library/difficulty';
import { loadArticle, loadIndex } from '../library/fetch';
import { SOURCE_INFO } from '../library/sources';
import type { LibraryEntry, LibraryIndex } from '../library/types';
import { setPrefs, usePrefs } from '../lib/prefs';
import { takeWanted } from '../lib/wanted';
import { findArticle, isArticle, listTagged, saveArticle, topicsRead, type TextInfo } from '../read/shelf';
import { TOPICS } from '../types';
import { Picture } from './picture';

const TIERS: Record<Tier, { name: string; about: string }> = {
  1: { name: '入門', about: '句子短，常用字多。' },
  2: { name: '進階', about: '句子變長，開始有學術用字。' },
  3: { name: '挑戰', about: '接近雅思閱讀的長句和用字。' },
};
const PAGE = 30;
/** 邊查邊讀的速度，每分鐘約 120 字。 */
const minutes = (words: number) => Math.max(1, Math.round(words / 120));

function Row({ entry, text, busy, onOpen }: { entry: LibraryEntry; text: TextInfo | undefined; busy: boolean; onOpen: () => void }) {
  const progress = text && (text.finished ? '讀完了' : '讀到一半');
  return (
    <li class="entry">
      <button type="button" class="row article-row" data-busy={busy} onClick={onOpen}>
        <Picture name={entry.pic} size={44} />
        <span>
          <span class="word" lang="en">{entry.title}</span>
          {entry.titleZh && <span>{entry.titleZh}</span>}
          <span class="gloss">
            {SOURCE_INFO[entry.source].name}　{entry.date.slice(0, 4)} 年　{minutes(entry.words)} 分鐘
          </span>
          {(entry.zh || progress) && (
            <span class="tags">
              {progress && <span data-done={progress === '讀完了'}>{progress}</span>}
              {entry.zh && <span>有中文對照</span>}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

/** closed 每次關上文章就加一，用來更新讀過的記號。 */
export function ArticleLibrary({ library, closed, onOpen }: { library: ReadyLibrary; closed: number; onOpen: (text: TextInfo) => void }) {
  const { db } = library;
  const { browse } = usePrefs();
  const [index, setIndex] = useState<LibraryIndex | null>(null);
  const [texts, setTexts] = useState<ReadonlyMap<string, TextInfo>>(new Map());
  const [read, setRead] = useState<ReadonlyMap<string, number>>(new Map());
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState('');
  const [limit, setLimit] = useState(PAGE);

  const load = () => {
    setProblem('');
    loadIndex().then(setIndex, (error: unknown) => {
      console.error(error);
      setProblem('拿不到文章目錄。連上網路後再試一次。');
    });
  };
  useEffect(load, []);
  useEffect(() => void listTagged(db).then((list) => {
    setTexts(new Map(list.filter(isArticle).map((text) => [text.id.slice(4), text])));
    setRead(topicsRead(list));
  }), [closed]);

  const list = useMemo(() => pick(index?.articles ?? [], browse), [index, browse]);
  const change = (next: Partial<typeof browse>) => {
    setLimit(PAGE);
    setPrefs({ browse: { ...browse, ...next } });
  };

  const open = async (entry: LibraryEntry) => {
    if (busy) return;
    setBusy(entry.id);
    setProblem('');
    try {
      onOpen((await findArticle(db, entry.id)) ?? (await saveArticle(db, await loadArticle(entry.id), new Date())));
    } catch (error) {
      console.error(error);
      setProblem(`「${entry.titleZh ?? entry.title}」還沒存到這台裝置。連上網路後再打開。`);
    } finally {
      setBusy('');
    }
  };

  useEffect(() => {
    if (!index) return;
    const id = takeWanted();
    const entry = id && index.articles.find((article) => article.id === id);
    if (entry) void open(entry);
  }, [index]);

  return (
    <>
      <fieldset class="segmented tiers" aria-label="難度">
        {([1, 2, 3] as const).map((tier) => (
          <label key={tier}>
            <input type="radio" name="tier" class="hidden" checked={browse.tier === tier} onChange={() => change({ tier })} />
            {TIERS[tier].name}
          </label>
        ))}
      </fieldset>
      <p class="gloss about">{TIERS[browse.tier].about}</p>
      <fieldset class="topics" aria-label="主題">
        {['', ...TOPICS].map((topic) => (
          <label key={topic}>
            <input type="radio" name="topic" class="hidden" checked={browse.topic === topic} onChange={() => change({ topic })} aria-label={topic ? `${topic}，讀過 ${read.get(topic) ?? 0} 篇` : '全部主題'} />
            {topic || '全部'}
            {read.has(topic) && <small>✓{read.get(topic)}</small>}
          </label>
        ))}
      </fieldset>
      <div class="filters">
        <select aria-label="排序" value={browse.order} onChange={(event) => change({ order: event.currentTarget.value as typeof browse.order })}>
          <option value="new">最新</option>
          <option value="easy">由易到難</option>
        </select>
        <label class="auto">
          <input type="checkbox" role="switch" checked={browse.zhOnly} onChange={(event) => change({ zhOnly: event.currentTarget.checked })} />
          有中文
        </label>
      </div>
      {problem && (
        <p class="problem" role="alert">
          {problem}
          {!index && <button type="button" class="quiet" onClick={load}>再試一次</button>}
        </p>
      )}
      {index && <p class="count">{list.length} 篇，{index.updated.replaceAll('-', '/')} 更新</p>}
      <ul class="entries">
        {list.slice(0, limit).map((entry) => <Row key={entry.id} entry={entry} text={texts.get(entry.id)} busy={busy === entry.id} onOpen={() => void open(entry)} />)}
      </ul>
      {index && list.length === 0 && <p class="lead">沒有符合的文章。換一個主題，或取消「有中文」。</p>}
      {list.length > limit && <button type="button" class="more second" onClick={() => setLimit(limit + PAGE)}>再列 {Math.min(PAGE, list.length - limit)} 篇</button>}
    </>
  );
}
