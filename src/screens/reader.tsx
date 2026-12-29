import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { SAMPLE_ID } from '../data/sample';
import type { ReadyLibrary } from '../db/library';
import { geminiKey, setPrefs, usePrefs } from '../lib/prefs';
import { segments, unitAt, type Annotation } from '../read/annotate';
import type { Block, Chapter } from '../read/epub';
import { getChapter, giveConsent, savePlace, type TextInfo } from '../read/shelf';
import { sentenceAt, wordAt } from '../read/text';
import { useNotes, type NoteState } from '../read/use-notes';
import { WordsRead } from '../read/words-read';
import { stopSpeaking } from '../speech/speak';
import { useStudyTime } from '../study/use-study-time';
import { WordSheet, type Selection } from './word-sheet';

/** 點到的位置在哪一段的第幾個字元。 */
function hitTest(x: number, y: number): { block: number; offset: number; node: Text; at: number } | null {
  const caret = document.caretPositionFromPoint?.(x, y);
  const range = caret ? null : document.caretRangeFromPoint?.(x, y);
  const node = caret?.offsetNode ?? range?.startContainer;
  const at = caret?.offset ?? range?.startOffset ?? 0;
  if (!(node instanceof Text)) return null;
  const segment = node.parentElement?.closest<HTMLElement>('[data-start]');
  const block = segment?.closest<HTMLElement>('[data-block]');
  if (!segment || !block) return null;
  return { block: Number(block.dataset.block), offset: Number(segment.dataset.start) + at, node, at };
}

/** 點在行尾空白處時，瀏覽器會回傳最近的字；離太遠就不算。 */
function near(node: Text, at: number, x: number, y: number): boolean {
  const range = document.createRange();
  range.setStart(node, Math.max(0, at - 1));
  range.setEnd(node, Math.min(node.length, at + 1));
  return [...range.getClientRects()].some((r) => x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8);
}

interface BlockProps {
  block: Block;
  index: number;
  note: Annotation | undefined;
  state: NoteState | undefined;
  selection: Selection | null;
  onHard: (index: number) => void;
}

function Paragraph({ block, index, note, state, selection, onHard }: BlockProps) {
  const Tag = block.kind === 'heading' ? 'h3' : 'p';
  return (
    <Tag data-block={index} data-state={state === 'loading' ? 'loading' : undefined}>
      {segments(block.text, note, selection).map((segment) => (
        <>
          <span data-start={segment.start} class={`${segment.key ? 'key' : ''} ${segment.selected ? 'selected' : ''}`}>{segment.text}</span>
          {segment.hard !== undefined && <button type="button" class="hard" data-level={note!.hard[segment.hard]!.level} onClick={() => onHard(segment.hard!)}>難句{note!.hard[segment.hard]!.level && ` ${note!.hard[segment.hard]!.level}`}</button>}
        </>
      ))}
    </Tag>
  );
}

export function Reader({ library, text, onClose }: { library: ReadyLibrary; text: TextInfo; onClose: () => void }) {
  const { db } = library;
  const dialog = useRef<HTMLDialogElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [chapterIndex, setChapterIndex] = useState(text.place.chapter);
  const [chapter, setChapter] = useState<Chapter>();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [consent, setConsent] = useState(text.consent);
  const key = geminiKey.use();
  const { autoNotes } = usePrefs();
  const { notes, states, ready, request, redo } = useNotes(db, text.id, text.title, chapterIndex, chapter);
  const active = Boolean(key) && consent;
  const record = useStudyTime(db, 'reading');
  const wordsRead = useMemo(() => new WordsRead(chapter?.blocks.map((block) => block.text) ?? []), [chapter]);

  useLayoutEffect(() => {
    dialog.current?.showModal();
    dialog.current?.focus();
    return stopSpeaking;
  }, []);

  useEffect(() => {
    let alive = true;
    setChapter(undefined);
    setSelection(null);
    void getChapter(db, text.id, chapterIndex).then((value) => alive && setChapter(value));
    return () => {
      alive = false;
    };
  }, [chapterIndex]);

  // 回到上次讀到的段落
  const restore = useRef<number | null>(text.place.block);
  useLayoutEffect(() => {
    if (!chapter || !page.current) return;
    const block = restore.current;
    restore.current = null;
    if (block) page.current.querySelector(`[data-block="${block}"]`)?.scrollIntoView();
    else page.current.scrollTop = 0;
  }, [chapter]);

  // 邊讀邊記位置，並註解看得到的段落
  const latest = useRef(request);
  latest.current = request;
  useEffect(() => {
    const root = page.current;
    if (!root || !chapter || !ready) return;
    const visible = new Set<number>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const block = Number((entry.target as HTMLElement).dataset.block);
          if (entry.isIntersecting) {
            visible.add(block);
            wordsRead.show(block, Date.now());
          } else {
            visible.delete(block);
            record({ words: wordsRead.hide(block, Date.now()) });
          }
        }
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (visible.size === 0) return;
          void savePlace(db, text.id, { chapter: chapterIndex, block: Math.min(...visible) });
          if (!active || !autoNotes) return;
          for (const block of [...visible].sort((a, b) => a - b)) {
            if (chapter.blocks[block]?.kind === 'text') latest.current(block);
          }
        }, 400);
      },
      { root },
    );
    for (const element of root.querySelectorAll('[data-block]')) observer.observe(element);
    // 切到別的 app 時先結算，停在背景的時間不算
    const visibility = () => {
      if (document.hidden) record({ words: wordsRead.hideAll(Date.now()) });
      else for (const block of visible) wordsRead.show(block, Date.now());
    };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      record({ words: wordsRead.hideAll(Date.now()) });
    };
  }, [chapter, ready, active, autoNotes]);

  // 面板打開後，選到的字如果被蓋住就往上捲；句子太長放不下時，保留開頭
  useEffect(() => {
    const root = page.current;
    const boxes = [...(root?.querySelectorAll('.selected') ?? [])].map((element) => element.getBoundingClientRect());
    if (!root || boxes.length === 0) return;
    const view = root.getBoundingClientRect();
    const hidden = boxes.at(-1)!.bottom + 24 - view.bottom;
    const room = boxes[0]!.top - 24 - view.top;
    if (hidden > 0) root.scrollBy({ top: Math.min(hidden, room), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [selection]);

  const onTap = (event: MouseEvent) => {
    if ((event.target as Element).closest('button') || !chapter) return;
    if (!getSelection()?.isCollapsed) return; // 正在選取文字
    const hit = hitTest(event.clientX, event.clientY);
    const body = hit && chapter.blocks[hit.block]?.text;
    const word = hit && body && near(hit.node, hit.at, event.clientX, event.clientY) ? wordAt(body, hit.offset) : null;
    if (!hit || !body || !word) return setSelection(null);
    const unit = unitAt(notes.get(hit.block), word.start);
    const { start, end } = unit ?? word;
    setSelection({ kind: 'word', block: hit.block, start, end, word: body.slice(start, end), sentence: sentenceAt(body, word.start).text });
    record({ lookups: 1 });
    if (active) request(hit.block, true);
  };

  // 註解回來後，把選到的單字擴大成整個片語
  const unit = selection?.kind === 'word' ? unitAt(notes.get(selection.block), selection.start) : undefined;
  const shown = useMemo(() => {
    // 重新註解後，難句改用新的解析
    if (selection?.kind === 'hard') return { ...selection, hard: notes.get(selection.block)?.hard.find((hard) => hard.start === selection.start) ?? selection.hard };
    if (!selection || !unit || !chapter) return selection;
    return { ...selection, start: unit.start, end: unit.end, word: chapter.blocks[selection.block]!.text.slice(unit.start, unit.end) };
  }, [selection, unit, chapter, notes]);

  const agree = () => {
    void giveConsent(db, text.id);
    setConsent(true);
    if (selection) request(selection.block, true);
  };
  const last = text.chapterTitles.length - 1;

  return (
    <dialog ref={dialog} tabindex={-1} class="reader" aria-label="閱讀" onClose={onClose}>
      <header>
        {last > 0 ? (
          <select aria-label="章節" value={chapterIndex} onChange={(event) => setChapterIndex(Number(event.currentTarget.value))}>
            {text.chapterTitles.map((title, index) => <option key={index} value={index}>{title}</option>)}
          </select>
        ) : <span />}
        {active && (
          <label class="auto">
            <input type="checkbox" role="switch" checked={autoNotes} onChange={(event) => setPrefs({ autoNotes: event.currentTarget.checked })} />
            邊讀邊註解
          </label>
        )}
        <button type="button" class="quiet" onClick={() => dialog.current?.close()}>關閉</button>
      </header>
      <div ref={page} class="page" onClick={onTap}>
        <article lang="en">
          {chapterIndex === 0 && (
            <div class="masthead">
              <h2>{text.title}</h2>
              {text.author && <p lang="zh-Hant-TW">{text.author}</p>}
            </div>
          )}
          {chapter?.blocks.map((block, index) => (
            <Paragraph
              key={index}
              block={block}
              index={index}
              note={notes.get(index)}
              state={states.get(index)}
              selection={shown?.block === index ? shown : null}
              onHard={(which) => {
                const hard = notes.get(index)!.hard[which]!;
                setSelection({ kind: 'hard', block: index, start: hard.start, end: hard.end, hard, sentence: block.text.slice(hard.start, hard.end) });
              }}
            />
          ))}
        </article>
        {chapter && chapterIndex < last && (
          <button type="button" class="next" onClick={() => setChapterIndex(chapterIndex + 1)}>下一章：{text.chapterTitles[chapterIndex + 1]}</button>
        )}
      </div>
      {shown && (
        <WordSheet
          library={library}
          selection={shown}
          unit={unit}
          note={notes.get(shown.block)}
          state={states.get(shown.block)}
          consent={consent}
          byGemini={text.id !== SAMPLE_ID}
          onConsent={agree}
          onRetry={() => request(shown.block, true)}
          onRedo={() => redo(shown.block)}
          onClose={() => setSelection(null)}
        />
      )}
    </dialog>
  );
}
