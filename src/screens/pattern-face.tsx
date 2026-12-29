import { useState } from 'preact/hooks';
import { saveMine, updateCard, useLibrary } from '../db/library';
import { cloze } from '../lib/cloze';
import { geminiKey, getPrefs } from '../lib/prefs';
import { checkSentence, moreExamples, type Checked } from '../read/annotate';
import { GEMINI_MESSAGE, GeminiError } from '../read/gemini';
import type { Card, Pattern } from '../types';
import { SpeakButton } from './speak-button';

/** 按了才問 Gemini；忙的時候按鈕換字，失敗寫出原因。 */
function useAsk() {
  const key = geminiKey.use();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const ask = async (work: (access: { key: string; model: string }) => Promise<void>) => {
    setBusy(true);
    setProblem('');
    try {
      await work({ key, model: getPrefs().model });
    } catch (error) {
      if (!(error instanceof GeminiError)) console.error(error);
      setProblem(error instanceof GeminiError ? GEMINI_MESSAGE[error.reason] : '沒有存下來，請再試一次。');
    } finally {
      setBusy(false);
    }
  };
  return { able: Boolean(key), busy, ask, problem: problem && <p class="problem" role="alert">{problem}</p> };
}

function More({ card, pattern }: { card: Card; pattern: Pattern }) {
  const library = useLibrary();
  const latest = (library.status === 'ready' && library.cards.find(({ id }) => id === card.id)) || card;
  const examples = latest.pattern?.more ?? [];
  const { able, busy, ask, problem } = useAsk();
  if (!able && examples.length === 0) return null;
  const add = () => ask(async (access) => updateCard({ ...latest, pattern: { ...(latest.pattern ?? pattern), more: await moreExamples(access, card) } }));
  return (
    <section class="more-examples">
      {examples.length > 0 && <h3>更多例句</h3>}
      <ul>
        {examples.map(({ en, zh }) => <li key={en}><p lang="en">{en}</p><p class="gloss">{zh}</p><SpeakButton text={en} label="播放這句" /></li>)}
      </ul>
      {examples.length === 0 && <button type="button" class="second" disabled={busy} onClick={add}>{busy ? '寫例句中' : '再看三個例句'}</button>}
      {problem}
    </section>
  );
}

/** 照句型自己寫一句。寫的時候不看參考，寫完再打開。 */
function Practice({ card, pattern }: { card: Card; pattern: Pattern }) {
  const library = useLibrary();
  // 複習時的卡片是翻開前的版本，已存的句子以資料庫為準
  const saved = (library.status === 'ready' && library.cards.find(({ id }) => id === card.id)?.pattern?.mine) || '';
  const [text, setText] = useState(saved);
  const [shown, setShown] = useState(false);
  const [problem, setProblem] = useState(false);
  const [checked, setChecked] = useState<(Checked & { mine: string }) | null>(null);
  const gemini = useAsk();
  const mine = text.trim();
  const save = () => {
    if (text.trim() === saved) return;
    saveMine(card.id, text.trim()).then(() => setProblem(false), (error) => {
      console.error(error);
      setProblem(true);
    });
  };
  return (
    <div class="practice">
      <h3>換你寫</h3>
      <p>{pattern.prompt}</p>
      <textarea
        rows={2}
        lang="en"
        aria-label="照句型寫一句英文"
        autocapitalize="sentences"
        value={text}
        onInput={(event) => setText(event.currentTarget.value)}
        onBlur={save}
        onKeyDown={(event) => {
          if (event.isComposing || event.key !== 'Enter' || event.shiftKey) return;
          event.preventDefault();
          event.currentTarget.blur(); // 寫完按 Enter 就存好，看參考
          setShown(true);
        }}
      />
      {shown && <div class="answer-line"><p class="reference" lang="en">{pattern.answer}</p><SpeakButton text={pattern.answer} label="播放參考寫法" /></div>}
      <div class="actions">
        {!shown && <button type="button" class="second" onClick={() => setShown(true)}>看參考寫法</button>}
        {gemini.able && mine && checked?.mine !== mine && (
          <button type="button" class="second" disabled={gemini.busy} onClick={() => gemini.ask(async (access) => setChecked({ ...(await checkSentence(access, card, mine)), mine }))}>{gemini.busy ? '檢查中' : '檢查我寫的'}</button>
        )}
      </div>
      {gemini.problem}
      {checked?.mine === mine && mine && (
        <div aria-live="polite">
          <p><b>{checked.good ? '寫對了' : '可以這樣改'}</b></p>
          <div class="answer-line"><p class="reference" lang="en">{checked.fixed}</p><SpeakButton text={checked.fixed} label="播放改好的句子" /></div>
          <p class="gloss">{checked.why}</p>
        </div>
      )}
      {text.trim() !== '' && text.trim() === saved && <p class="gloss" role="status">已存在這張卡上</p>}
      {problem && <p class="problem" role="alert">句子沒有存下來，請再試一次。</p>}
    </div>
  );
}

/** 句型卡：正面看中文補空格，翻開看句型和用法。 */
export function PatternFace({ card, pattern, open, from }: { card: Card; pattern: Pattern; open: boolean; from: 'next' | 'previous' | null }) {
  return (
    <div class="face pattern" data-open={open} data-from={from}>
      <p class="meta">{['句型', card.band && `Band ${card.band}`].filter(Boolean).join('　')}</p>
      <p class="pattern-zh">{card.exampleZh}</p>
      <p class="cloze" lang="en">
        {cloze(card.example, pattern.blanks).map((piece, index) =>
          !piece.blank ? piece.text : open ? <mark key={index}>{piece.text}</mark> : (
            <span key={index} class="blank" role="img" aria-label="空格">{piece.text.replace(/\S/g, '\u2002')}</span>
          ))}
      </p>
      <div class="answer" inert={!open}>
        <div>
          <div class="listen">
            <SpeakButton text={card.example} label="播放例句" show="聽例句" />
            <SpeakButton text={card.example} label="慢慢播放例句" show="慢速" slow />
          </div>
          <div class="rule">
            <p class="template" lang="en">{card.word}</p>
            <p class="zh">{card.zh}</p>
            <p>{pattern.use}</p>
          </div>
          {pattern.parts.length > 0 && (
            <dl class="parts">
              {pattern.parts.map((part, index) => <div key={index}><dt>{part.label}</dt><dd><span lang="en">{part.en}</span>{part.note}</dd></div>)}
            </dl>
          )}
          {open && <More card={card} pattern={pattern} />}
          {open && pattern.prompt && <Practice card={card} pattern={pattern} />}
        </div>
      </div>
    </div>
  );
}
