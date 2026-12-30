import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { addCard, findCard, updateCard, useLibrary } from '../db/library';
import { chainOf, hasChain, linkOf, ownRootOf, type Link } from '../lib/chains';
import { pictureOf } from '../lib/pics';
import { geminiKey, getPrefs } from '../lib/prefs';
import { showCard } from '../lib/viewer';
import { checkRoot, makeCard } from '../read/annotate';
import { complete, isRough } from '../read/complete';
import { GEMINI_MESSAGE, GeminiError } from '../read/gemini';
import { chainBack, closeChain, openChain } from '../lib/trail';
import { levelOf } from '../library/words';
import { stopSpeaking } from '../speech/speak';
import type { Card } from '../types';
import { Dictionary } from './dictionary';
import { SpeakButton } from './speak-button';

/** 字根畫上螢光筆的單字。 */
const Marked = ({ link }: { link: Link }) => <>{link.parts.map((part, index) => (part.root ? <mark key={index}>{part.text}</mark> : part.text))}</>;

function Breakdown({ link }: { link: Link }) {
  const known = link.parts.filter((part) => part.zh);
  if (known.length < 2 && !link.hint) return null;
  return (
    <div class="breakdown">
      <p>{known.map((part, index) => (
        <span key={index}>{index > 0 && ' ＋ '}<b lang="en">{part.root ? <mark>{part.text}</mark> : part.text}</b> {part.zh}</span>
      ))}</p>
      {link.hint && <p>{link.hint}</p>}
    </div>
  );
}

function Words({ words }: { words: readonly string[] }) {
  return (
    <span class="chips" lang="en">
      {words.map((word) => (hasChain(word) ? <button key={word} type="button" onClick={() => openChain(word)}>{word}</button> : <span key={word}>{word}</span>))}
    </span>
  );
}

const picsOf = (cards: readonly Card[]) => new Set(cards.flatMap((card) => pictureOf(card) ?? []));
const messageOf = (error: unknown) => {
  if (error instanceof GeminiError) return GEMINI_MESSAGE[error.reason];
  console.error(error);
  return '沒有存下來，請再試一次。';
};

/** 自己加的卡缺例句或字根時，一鍵補齊。 */
function Complete({ card }: { card: Card }) {
  const key = geminiKey.use();
  const library = useLibrary();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  if (!key || !isRough(card)) return null;
  const run = async () => {
    setBusy(true);
    setProblem('');
    try {
      await updateCard(await complete({ key, model: getPrefs().model }, card, picsOf(library.status === 'ready' ? library.cards : [])));
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section class="chain-preview">
      <button type="button" class="second" disabled={busy} onClick={run}>{busy ? '補齊中' : '請 Gemini 補上字根和缺少的內容'}</button>
      {problem && <p class="problem" role="alert">{problem}</p>}
    </section>
  );
}

/** 卡片頁：把以前加的卡一次補齊。 */
export function CompleteAll({ cards }: { cards: readonly Card[] }) {
  const key = geminiKey.use();
  const rough = cards.filter(isRough);
  const [left, setLeft] = useState<number | null>(null);
  const [problem, setProblem] = useState('');
  const stop = useRef(false);
  useEffect(() => () => void (stop.current = true), []);
  if (!key || (rough.length === 0 && left === null)) return null;
  const run = async () => {
    stop.current = false;
    setProblem('');
    const used = picsOf(cards);
    const waiting = [...rough];
    setLeft(waiting.length);
    // 三張同時補，快又不容易撞到用量上限
    const work = async () => {
      for (let card = waiting.shift(); card && !stop.current; card = waiting.shift()) {
        try {
          await updateCard(await complete({ key, model: getPrefs().model }, card, used));
          setLeft((count) => (count ?? 1) - 1);
        } catch (error) {
          stop.current = true;
          setProblem(messageOf(error));
        }
      }
    };
    await Promise.all([work(), work(), work()]);
    setLeft(null);
  };
  return (
    <div class="offer">
      {left === null ? (
        <>
          <p>{rough.length} 張自己加的卡還缺字根或例句。這些字和例句會傳給 Gemini 補齊，已經寫好的內容不會動。</p>
          <button type="button" class="second" onClick={run}>一次補齊 {rough.length} 張</button>
        </>
      ) : (
        <p role="status">補齊中，還剩 {left} 張 <button type="button" class="quiet" onClick={() => (stop.current = true)}>停止</button></p>
      )}
      {problem && <p class="problem" role="alert">{problem}</p>}
    </div>
  );
}

const ByGemini = () => <p class="gloss">字根由 Gemini 整理，可能有錯。</p>;

/** 單字卡答案最下面：拆解，和幾個同字根的字。 */
export function ChainPreview({ card }: { card: Card }) {
  const chain = useMemo(() => chainOf(card.word), [card.word]);
  const own = chain.roots.length === 0 ? ownRootOf(card.word, [card]) : undefined;
  const link = linkOf(card.word) ?? own?.link;
  const root = chain.roots[0] ?? own?.root;
  if (!root && !chain.family.length && !chain.tenses.length) return <Complete card={card} />;
  const others = root?.links.filter((other) => other.word !== card.word).slice(0, 4) ?? [];
  return (
    <section class="chain-preview" aria-label="詞族">
      {link && <Breakdown link={link} />}
      {others.length > 0 ? (
        <ul>
          {others.map((other) => (
            <li key={other.word}><button type="button" onClick={() => openChain(other.word)}><span lang="en"><Marked link={other} /></span> {other.zh}</button></li>
          ))}
        </ul>
      ) : <Words words={chain.family.length ? chain.family.slice(0, 4) : chain.tenses} />}
      <button type="button" class="second" onClick={() => openChain(card.word)}>詞族</button>
      {own && <ByGemini />}
      <Complete card={card} />
    </section>
  );
}

function AddLink({ word, zh, cards }: { word: string; zh: string; cards: readonly Card[] }) {
  const key = geminiKey.use();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const existing = findCard(cards, word);
  if (existing) {
    const see = () => {
      closeChain();
      showCard(existing);
    };
    return <button type="button" class="add" onClick={see}>看這張卡</button>;
  }
  const add = async () => {
    setBusy(true);
    setProblem('');
    try {
      const made = key ? await makeCard({ key, model: getPrefs().model }, word, '', picsOf(cards), zh) : null;
      await addCard(made ? { ...made, word, zh, root: checkRoot(word, made.root ?? undefined) } : { word, ipa: '', pos: '', en: '', zh, example: '', exampleZh: '', collocations: [], synonyms: [], topics: [], band: null });
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" class="add" disabled={busy} onClick={add}>{busy ? '製作單字卡中' : '加入單字卡'}</button>
      {problem && <p class="problem" role="alert">{problem}</p>}
    </>
  );
}

function Page({ word }: { word: string }) {
  const library = useLibrary();
  const cards = library.status === 'ready' ? library.cards : [];
  const chain = useMemo(() => chainOf(word), [word]);
  const own = chain.roots.length === 0 ? ownRootOf(word, cards) : undefined;
  const link = linkOf(word) ?? own?.link;
  const roots = own ? [own.root] : chain.roots;
  const card = findCard(cards, word);
  const zh = card?.zh ?? link?.zh ?? '';
  const level = levelOf(word);
  /** 沒有中文的字，借同一家的字來說明。 */
  const relative = zh ? undefined : chain.family.map(linkOf).find(Boolean);
  return (
    <div class="chain-page">
      <div class="sheet-word">
        <p class="word" lang="en">{word}</p>
        <SpeakButton text={word} label={`播放 ${word}`} />
        {level && <span class="level">{level}</span>}
      </div>
      {zh && <p class="sheet-zh">{zh}</p>}
      {relative && <p class="gloss"><span lang="en">{relative.word}</span> {relative.zh}</p>}
      {zh && library.status === 'ready' && <AddLink key={word} word={word} zh={zh} cards={cards} />}
      {chain.tenses.length > 0 && <section class="kin"><h3>時態</h3><p class="tenses" lang="en">{chain.tenses.join(' → ')}</p></section>}
      {chain.family.length > 0 && <section class="kin"><h3>衍生詞</h3><Words words={chain.family} /></section>}
      {card && card.synonyms.length > 0 && <section class="kin"><h3>同義詞</h3><Words words={card.synonyms} /></section>}
      {roots.map((root, index) => (
        <section key={root.forms[0]}>
          <div class="kin"><h3>字根</h3><p><mark lang="en">{root.forms.join('、')}</mark> {root.zh}</p></div>
          {index === 0 && link && <Breakdown link={link} />}
          {own && <ByGemini />}
          <ul class="links">
            {root.links.filter((other) => other.word !== word).map((other) => (
              <li key={other.word}>
                <button type="button" onClick={() => openChain(other.word)}>
                  <span class="word" lang="en"><Marked link={other} /></span>
                  <span>{other.zh}{other.hint && <small>{other.hint}</small>}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!zh && <Dictionary word={word} start />}
    </div>
  );
}

export function ChainViewer({ trail }: { trail: readonly string[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const word = trail.at(-1)!;
  useLayoutEffect(() => {
    dialog.current?.showModal();
    return stopSpeaking;
  }, []);
  useLayoutEffect(() => {
    body.current?.scrollTo(0, 0);
    dialog.current?.focus(); // 點過的按鈕換頁後不見了，焦點留在這一層
  }, [trail]);
  return (
    <dialog ref={dialog} tabindex={-1} class="viewer chain" aria-label="詞族" onClose={closeChain} onClick={(event) => event.target === dialog.current && dialog.current?.close()}>
      <header>
        {trail.length > 1 ? <button type="button" class="quiet" onClick={chainBack}>返回 {trail.at(-2)}</button> : <span>詞族</span>}
        <button type="button" class="quiet" onClick={() => dialog.current?.close()}>關閉</button>
      </header>
      <div ref={body} class="chain-body"><Page key={word} word={word} /></div>
    </dialog>
  );
}

/** 閱讀時查到的字：有字根才開一頁；只有幾個衍生詞就直接列出來。 */
export function ChainButton({ word }: { word: string }) {
  const { roots: [root], family, tenses } = chainOf(word);
  const others = family.length > 0 ? family : tenses.filter((form) => form !== word);
  if (root) {
    return (
      <button type="button" class="chain-open" onClick={() => openChain(word)}>
        詞族 <span><mark lang="en">{root.forms[0]}</mark> {root.zh}</span>
      </button>
    );
  }
  return others.length > 0 ? <div class="chain-inline"><span>詞族</span><Words words={others} /></div> : null;
}
