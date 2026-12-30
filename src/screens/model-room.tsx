import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ReadyLibrary } from '../db/library';
import { useKeys } from '../lib/keys';
import { sentenceAt, wordAt } from '../read/text';
import { useStudyTime } from '../study/use-study-time';
import { countWords } from '../write/issues';
import type { Model } from '../write/models';
import { Icon } from './dock-icon';
import { WordPeek } from './word-peek';

/** 點到的字，連同它在這一段裡的位置。 */
function tapped(event: MouseEvent, paragraph: HTMLElement): { word: string; sentence: string } | null {
  const caret = document.caretPositionFromPoint?.(event.clientX, event.clientY);
  const range = caret ? null : document.caretRangeFromPoint?.(event.clientX, event.clientY);
  const node = caret?.offsetNode ?? range?.startContainer;
  if (!node || !paragraph.contains(node)) return null;
  const before = document.createRange();
  before.setStart(paragraph, 0);
  before.setEnd(node, caret?.offset ?? range!.startOffset);
  const text = paragraph.textContent ?? '';
  const at = before.toString().length;
  const span = wordAt(text, at);
  return span && { word: span.text.toLowerCase(), sentence: sentenceAt(text, at).text };
}

/** 範文：讀，或把好用的說法填回去。填空只要點選項，手機單手就能做。 */
export function ModelRoom({ library, model, choicesFor, onWrite, onClose }: { library: ReadyLibrary; model: Model; choicesFor: (model: Model, answer: string) => string[]; onWrite: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<'read' | 'fill'>('read');
  const [open, setOpen] = useState('');
  const [peek, setPeek] = useState<{ word: string; sentence: string } | null>(null);
  const blanks = model.paragraphs.flatMap(({ pieces }, paragraph) => pieces.flatMap(({ text, zh }, piece) => (zh ? [{ id: `${paragraph}-${piece}`, text, zh }] : [])));
  /** 填到第幾格。 */
  const [filled, setFilled] = useState(0);
  const [wrong, setWrong] = useState<readonly string[]>([]);
  const [missed, setMissed] = useState(0);
  useStudyTime(library.db, 'practice');
  useLayoutEffect(() => {
    dialog.current?.showModal();
    dialog.current?.focus();
  }, []);
  useLayoutEffect(() => {
    if (mode === 'fill') dialog.current?.querySelector('[data-now]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [mode, filled]);
  const now = blanks[filled];
  const pick = (text: string) => {
    if (text !== now?.text) {
      if (wrong.length === 0) setMissed(missed + 1);
      setWrong([...wrong, text]);
      return;
    }
    setWrong([]);
    setFilled(filled + 1);
  };
  const choices = mode === 'fill' && now ? choicesFor(model, now.text) : [];
  useKeys((event) => {
    const text = choices[Number(event.key) - 1];
    if (text && !wrong.includes(text)) pick(text);
  });
  const words = countWords(model.paragraphs.map(({ pieces }) => pieces.map(({ text }) => text).join('')).join(' '));

  return (
    <dialog ref={dialog} tabindex={-1} class="model" aria-label="範文" onClose={onClose}>
      <header>
        <fieldset class="segmented" aria-label="練法">
          {([['read', '讀'], ['fill', '填空']] as const).map(([id, name]) => <label key={id}><input type="radio" name="model-mode" class="hidden" checked={mode === id} onChange={() => { setMode(id); setPeek(null); setOpen(''); }} />{name}</label>)}
        </fieldset>
        <button type="button" class="quiet" onClick={() => dialog.current?.close()}>關閉</button>
      </header>
      <div class="model-body">
        <section class="asked" aria-label="題目">
          <h2>{model.zh}</h2>
          <p lang="en">{model.prompt}</p>
          <small>Task {model.task}　{words} 字</small>
        </section>
        <article>
          {model.paragraphs.map(({ role, pieces }, paragraph) => (
            <section key={paragraph}>
              <h3>{role}</h3>
              <p lang="en" onClick={(event) => { if (mode === 'read') { setOpen(''); setPeek(tapped(event, event.currentTarget)); } }}>
                {pieces.map(({ text, zh }, piece) => {
                  const id = `${paragraph}-${piece}`;
                  if (!zh) return <span key={id}>{text}</span>;
                  // 用 span 才能跟著句子換行，button 會整塊掉到下一行
                  if (mode === 'read') {
                    const show = () => { setPeek(null); setOpen(open === id ? '' : id); };
                    return <span key={id} role="button" tabindex={0} class="phrase" aria-expanded={open === id} onClick={(event) => { event.stopPropagation(); show(); }} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); show(); } }}>{text}{open === id && <small lang="zh-Hant">{zh}</small>}</span>;
                  }
                  const at = blanks.findIndex((one) => one.id === id);
                  return <span key={id} class="gapped" data-now={at === filled || undefined} data-done={at < filled || undefined}>{at < filled ? text : zh}</span>;
                })}
              </p>
            </section>
          ))}
        </article>
      </div>
      <footer>
        {mode === 'read' ? (
          <button type="button" onClick={onWrite}><Icon name="pen" />照這個架構寫</button>
        ) : now ? (
          <div class="word-bank" role="group" aria-label={`${now.zh}，第 ${filled + 1} 格，共 ${blanks.length} 格`}>
            {choices.map((text, index) => <button key={text} type="button" lang="en" disabled={wrong.includes(text)} onClick={() => pick(text)}>{text}<kbd aria-hidden="true">{index + 1}</kbd></button>)}
          </div>
        ) : (
          <>
            <p role="status">{blanks.length - missed} / {blanks.length} 一次答對</p>
            <button type="button" onClick={onWrite}><Icon name="pen" />換你寫</button>
          </>
        )}
      </footer>
      {peek && <WordPeek key={peek.word} library={library} title={model.zh} {...peek} onClose={() => setPeek(null)} />}
    </dialog>
  );
}
