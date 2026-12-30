import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { addCard, findCard, type ReadyLibrary } from '../db/library';
import { pictureOf } from '../lib/pics';
import { showCard } from '../lib/viewer';
import { geminiKey, getPrefs } from '../lib/prefs';
import { makeCard, makePattern, type Annotation, type HardSentence, type Level, type Unit } from '../read/annotate';
import { GEMINI_MESSAGE, GeminiError, type Access } from '../read/gemini';
import type { NoteState } from '../read/use-notes';
import type { CefrLevel } from '../library/words';
import type { Term } from '../library/types';
import type { Card } from '../types';
import { LocalZh } from './local-zh';
import { Dictionary } from './dictionary';
import { ChainButton } from './chain-lazy';
import { SpeakButton } from './speak-button';

export type Selection =
  | { kind: 'word'; block: number; start: number; end: number; word: string; sentence: string }
  | { kind: 'hard'; block: number; start: number; end: number; hard: HardSentence; sentence: string };

interface Props {
  library: ReadyLibrary;
  from: NonNullable<Card['from']>;
  selection: Selection;
  unit: Unit | undefined;
  /** 作者替這個詞寫的解釋。 */
  term: Term | undefined;
  level: CefrLevel | undefined;
  note: Annotation | undefined;
  state: NoteState | undefined;
  consent: boolean;
  byGemini: boolean;
  onConsent: () => void;
  onRetry: () => void;
  onRedo: () => void;
  onClose: () => void;
  wide: boolean;
  /** 這裡已經畫過線。 */
  marked: boolean;
  /** 畫線和筆記。 */
  children?: ComponentChildren;
}

/** 雅思官方說兩套分數沒有一對一對應，這裡只給大概範圍。 */
const IELTS: Record<Level, string> = { B2: '雅思約 5.5–6.5 分', C1: '雅思約 7–8 分', C2: '雅思約 8.5 分以上' };

function Hard({ hard }: { hard: HardSentence }) {
  return (
    <>
      <p class="sheet-zh">{hard.zh}</p>
      {hard.level && <p class="gloss">難度約 {hard.level}（{IELTS[hard.level]}）</p>}
      <dl class="parts">
        {hard.parts.map((part, index) => (
          <div key={index}>
            <dt>{part.label}</dt>
            <dd>
              <span lang="en">{part.en}</span>
              {part.note}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}

const See = ({ card }: { card: Card }) => <button type="button" class="add" onClick={() => showCard(card)}>看這張卡</button>;

/** 還停在這個字上才跳出卡片；已經去看別的就不打斷。 */
function useStillHere() {
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);
  return here;
}

function AddPattern({ library, from, hard, sentence, access }: { library: ReadyLibrary; from: NonNullable<Card['from']>; hard: HardSentence; sentence: string; access: Access }) {
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const existing = library.cards.find((card) => card.pattern && card.example === sentence);
  const here = useStillHere();
  if (existing) return <><p class="gloss" role="status">已做成句型卡：<span lang="en">{existing.word}</span></p><See card={existing} /></>;
  const add = async () => {
    setSaving(true);
    setProblem('');
    try {
      const { card, isNew } = await addCard({ ...(await makePattern(access, sentence, hard)), from });
      if (here.current) showCard(card);
      if (!isNew) setProblem(`句型卡裡已經有 ${card.word}`);
    } catch (error) {
      if (!(error instanceof GeminiError)) console.error(error);
      setProblem(error instanceof GeminiError ? GEMINI_MESSAGE[error.reason] : '句型卡沒有存下來，請再試一次。');
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <button type="button" class="add" disabled={saving} onClick={add}>{saving ? '製作句型卡中' : '做成句型卡'}</button>
      {problem && <p class="problem" role="alert">{problem}</p>}
    </>
  );
}

interface AddProps {
  library: ReadyLibrary;
  from: NonNullable<Card['from']>;
  word: string;
  sentence: string;
  unit: Unit | undefined;
  note: Annotation | undefined;
  /** 沒有金鑰，或這本書還沒同意傳給 Gemini 時是 null。 */
  access: Access | null;
}

export function AddCard({ library, from, word, sentence, unit, note, access }: AddProps) {
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<{ card: Card; isNew: boolean } | null>(null);
  const here = useStillHere();
  const [problem, setProblem] = useState('');
  const [zh, setZh] = useState('');
  const existing = findCard(library.cards, word);
  if (done || existing) {
    const card = done?.card ?? existing!;
    return (
      <>
        <p class="gloss" role="status">{done?.isNew ? `已加入單字卡：${card.word} ${card.zh}` : `單字卡裡已經有 ${card.word}：${card.zh}`}</p>
        <See card={card} />
      </>
    );
  }

  const add = async () => {
    setSaving(true);
    setProblem('');
    try {
      const translated = note?.hard.find((hard) => sentence.length === hard.end - hard.start)?.zh ?? '';
      const { card, isNew } = await addCard({
        ...(access
          ? await makeCard(access, word, sentence, new Set(library.cards.flatMap((card) => pictureOf(card) ?? [])))
          : { word, ipa: '', pos: unit?.pos ?? '', en: '', zh: unit?.zh ?? zh.trim(), example: sentence, exampleZh: translated, collocations: [], synonyms: [], topics: [], band: null }),
        from,
      });
      setDone({ card, isNew });
      if (here.current) showCard(card);
    } catch (error) {
      if (!(error instanceof GeminiError)) console.error(error);
      setProblem(error instanceof GeminiError ? GEMINI_MESSAGE[error.reason] : '單字卡沒有存下來，請再試一次。');
    } finally {
      setSaving(false);
    }
  };
  const needsMeaning = !unit && !access;
  return (
    <>
      {needsMeaning && (
        <input type="text" class="own" aria-label="自己填中文意思" placeholder="自己填中文意思" value={zh} onInput={(event) => setZh(event.currentTarget.value)} />
      )}
      <button type="button" class="add" disabled={saving || (needsMeaning && !zh.trim())} onClick={add}>
        {saving ? '製作單字卡中' : '加入單字卡'}
      </button>
      {problem && <p class="problem" role="alert">{problem}</p>}
    </>
  );
}

export function WordSheet({ library, from, selection, unit, term, level, note, state, consent, byGemini, onConsent, onRetry, onRedo, onClose, wide, marked, children }: Props) {
  const key = geminiKey.use();
  const word = selection.kind === 'word' ? selection.word : '';
  /** 還沒有意思可看，就直接攤開字典。 */
  const bare = !unit && !term && Boolean(note || !key);
  const access = consent && key ? { key, model: getPrefs().model } : null;

  return (
    <section class="sheet" aria-label={selection.kind === 'word' ? '單字解釋' : '難句解析'}>
      <button type="button" class="sheet-close quiet" onClick={onClose}>收起</button>
      <div aria-live="polite">
        {selection.kind === 'hard' ? (
          <Hard hard={selection.hard} />
        ) : (
          <>
            <div class="sheet-word">
              <p class="word" lang="en">{word}</p>
              <SpeakButton text={word} label={`播放 ${word}`} />
              {level && <span class="level">{level}</span>}
            </div>
            {term && (
              <div class="definition">
                {term.zh && <p class="sheet-zh">{term.zh}</p>}
                <p lang="en">{term.en}</p>
                <p class="gloss">作者的解釋</p>
              </div>
            )}
            {unit ? (
              <>
                <p class="gloss">在這句話裡{unit.pos && `（${unit.pos}）`}</p>
                <p class="sheet-zh">{unit.zh}</p>
              </>
            ) : note ? (
              <p class="gloss">這個字沒有註解。</p>
            ) : !key ? (
              <p class="gloss"><a href="#/settings">貼上 Gemini 金鑰</a>，顯示句中的意思</p>
            ) : !consent ? (
              <>
                <p>要看註解，這本書你讀到的段落會傳給 Google 的 Gemini。免費版金鑰的內容，Google 會用來改進產品。</p>
                <button type="button" class="add" onClick={onConsent}>同意，開始註解這本</button>
              </>
            ) : state && state !== 'loading' ? (
              <>
                <p class="problem" role="alert">{GEMINI_MESSAGE[state]}</p>
                <button type="button" class="add" onClick={onRetry}>再試一次</button>
              </>
            ) : (
              <p class="gloss">註解這一段中</p>
            )}
          </>
        )}
      </div>
      {note && byGemini && (
        <p class="gloss by">
          <span>Gemini 註解，可能有錯。</span>
          {key && consent && (
            <button type="button" class="quiet" disabled={state === 'loading'} onClick={onRedo}>
              {state === 'loading' ? '重新註解中' : '重新註解這段'}
            </button>
          )}
        </p>
      )}
      {note && state && state !== 'loading' && <p class="problem" role="alert">{GEMINI_MESSAGE[state]}</p>}
      {selection.kind === 'word' && <AddCard from={from} key={`${word} ${selection.sentence}`} library={library} word={word} sentence={selection.sentence} unit={unit} note={note} access={access} />}
      {selection.kind === 'hard' && access && <AddPattern from={from} key={selection.sentence} library={library} hard={selection.hard} sentence={selection.sentence} access={access} />}
      {word && !unit && <LocalZh key={`local ${word}`} text={word} label="在這台裝置翻譯這個字" />}
      {word && <LocalZh key={selection.sentence} text={selection.sentence} label="翻譯這句" />}
      {word ? (
        <details key={word} class="more" open={wide || bare || marked}>
          <summary>更多</summary>
          {children}
          <ChainButton word={word} />
          <Dictionary word={word} sentence={consent ? selection.sentence : undefined} start />
        </details>
      ) : children}
    </section>
  );
}
