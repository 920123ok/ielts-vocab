import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { addCard, findCard, useLibrary } from '../db/library';
import { chainOf, hasChain, linkOf, type Link } from '../lib/chains';
import { chainBack, closeChain, openChain } from '../lib/trail';
import { levelOf } from '../library/words';
import { stopSpeaking } from '../speech/speak';
import type { Card } from '../types';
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

/** 單字卡答案最下面：拆解，和幾個同字根的字。 */
export function ChainPreview({ card }: { card: Card }) {
  const chain = useMemo(() => chainOf(card.word), [card.word]);
  const link = linkOf(card.word);
  const root = chain.roots[0];
  if (!root && !chain.family.length && !chain.tenses.length) return null;
  const others = root?.links.filter((other) => other.word !== card.word).slice(0, 4) ?? [];
  return (
    <section class="chain-preview" aria-label="一串一起記">
      {link && <Breakdown link={link} />}
      {others.length > 0 ? (
        <ul>
          {others.map((other) => (
            <li key={other.word}><button type="button" onClick={() => openChain(other.word)}><span lang="en"><Marked link={other} /></span> {other.zh}</button></li>
          ))}
        </ul>
      ) : <Words words={chain.family.length ? chain.family.slice(0, 4) : chain.tenses} />}
      <button type="button" class="second" onClick={() => openChain(card.word)}>一串一起記</button>
    </section>
  );
}

function AddLink({ word, zh, cards }: { word: string; zh: string; cards: readonly Card[] }) {
  const [problem, setProblem] = useState(false);
  if (findCard(cards, word)) return <p class="gloss" role="status">已經在單字卡裡</p>;
  const add = async () => {
    setProblem(false);
    try {
      await addCard({ word, ipa: '', pos: '', en: '', zh, example: '', exampleZh: '', collocations: [], synonyms: [], topics: [], band: null });
    } catch (error) {
      console.error(error);
      setProblem(true);
    }
  };
  return (
    <>
      <button type="button" class="add" onClick={add}>加入單字卡</button>
      {problem && <p class="problem" role="alert">單字卡沒有存下來，請再試一次。</p>}
    </>
  );
}

function Page({ word }: { word: string }) {
  const library = useLibrary();
  const cards = library.status === 'ready' ? library.cards : [];
  const chain = useMemo(() => chainOf(word), [word]);
  const link = linkOf(word);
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
      {relative && <p class="gloss">同一家的 <span lang="en">{relative.word}</span>：{relative.zh}</p>}
      {link && <Breakdown link={link} />}
      {zh && library.status === 'ready' && <AddLink key={word} word={word} zh={zh} cards={cards} />}
      {chain.tenses.length > 0 && <><h3>不規則變化</h3><p class="tenses" lang="en">{chain.tenses.join(' → ')}</p></>}
      {chain.family.length > 0 && <><h3>詞形變化</h3><Words words={chain.family} /></>}
      {card && card.synonyms.length > 0 && <><h3>同義詞</h3><Words words={card.synonyms} /></>}
      {chain.roots.map((root) => (
        <section key={root.forms[0]}>
          <h3><mark lang="en">{root.forms.join('、')}</mark> {root.zh}</h3>
          <ul class="links">
            {root.links.map((other) => (
              <li key={other.word}>
                <button type="button" aria-current={other.word === word ? 'true' : undefined} onClick={() => other.word !== word && openChain(other.word)}>
                  <span class="word" lang="en"><Marked link={other} /></span>
                  <span>{other.zh}{other.hint && <small>{other.hint}</small>}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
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
    <dialog ref={dialog} tabindex={-1} class="viewer chain" aria-label="一串一起記" onClose={closeChain}>
      <header>
        {trail.length > 1 ? <button type="button" class="quiet" onClick={chainBack}>返回 {trail.at(-2)}</button> : <span>一串一起記</span>}
        <button type="button" class="quiet" onClick={() => dialog.current?.close()}>關閉</button>
      </header>
      <div ref={body} class="chain-body"><Page key={word} word={word} /></div>
    </dialog>
  );
}

/** 閱讀時查到的字，有東西可以串才出現。 */
export const ChainButton = ({ word }: { word: string }) =>
  hasChain(word) ? <button type="button" class="quiet chain-open" onClick={() => openChain(word)}>一串一起記</button> : null;
