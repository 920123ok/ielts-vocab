import { useState } from 'preact/hooks';
import { saveMine, useLibrary } from '../db/library';
import { cloze } from '../lib/cloze';
import type { Card, Pattern } from '../types';
import { SpeakButton } from './speak-button';

/** 照句型自己寫一句。寫的時候不看參考，寫完再打開。 */
function Practice({ card, pattern }: { card: Card; pattern: Pattern }) {
  const library = useLibrary();
  // 複習時的卡片是翻開前的版本，已存的句子以資料庫為準
  const saved = (library.status === 'ready' && library.cards.find(({ id }) => id === card.id)?.pattern?.mine) || '';
  const [text, setText] = useState(saved);
  const [shown, setShown] = useState(false);
  const [problem, setProblem] = useState(false);
  const save = () => {
    if (text.trim() === saved) return;
    saveMine(card.id, text.trim()).then(() => setProblem(false), (error) => {
      console.error(error);
      setProblem(true);
    });
  };
  return (
    <div class="practice">
      <p>換你寫：{pattern.prompt}</p>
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
      {shown ? <p class="reference" lang="en">{pattern.answer}</p> : <button type="button" class="second" onClick={() => setShown(true)}>看參考寫法</button>}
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
          <SpeakButton text={card.example} label="播放例句" />
          <p class="template" lang="en">{card.word}</p>
          <p class="zh">{card.zh}</p>
          <p>{pattern.use}</p>
          {pattern.parts.length > 0 && (
            <dl class="parts">
              {pattern.parts.map((part, index) => <div key={index}><dt>{part.label}</dt><dd><span lang="en">{part.en}</span>{part.note}</dd></div>)}
            </dl>
          )}
          {open && pattern.prompt && <Practice card={card} pattern={pattern} />}
        </div>
      </div>
    </div>
  );
}
