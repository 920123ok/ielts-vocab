import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { SAMPLE_ID } from '../data/sample';
import type { ReadyLibrary } from '../db/library';
import { geminiKey, setPrefs, usePrefs } from '../lib/prefs';
import { SOURCE_INFO } from '../library/sources';
import type { CefrLevel } from '../library/words';
import { LEVELS, segments, unitAt, type Annotation, type Mark } from '../read/annotate';
import type { Block, Chapter } from '../read/epub';
import { levelMarks, termMarks } from '../read/marks';
import { finish, getChapter, giveConsent, savePlace, type TextInfo } from '../read/shelf';
import { sentenceAt, wordAt } from '../read/text';
import type { Line } from '../read/lines';
import { pickedPieces, useLines, type Piece } from '../read/use-lines';
import { useNotes, type NoteState } from '../read/use-notes';
import { WordsRead } from '../read/words-read';
import { stopSpeaking } from '../speech/speak';
import { useWide } from '../lib/wide';
import { useStudyTime } from '../study/use-study-time';
import { LocalZh } from './local-zh';
import { Colours, LineEditor, LineList, PenBar, type Pen } from './line-tools';
import { WordSheet, type Selection } from './word-sheet';

/** 閱讀字體大小，單位 rem。 */
const SIZES = [1.125, 1.3125, 1.5, 1.75, 2];
const GAPS = [['tight', '緊'], ['normal', '適中'], ['loose', '鬆']] as const;
const FACES = [['serif', '書本體'], ['sans', '黑體']] as const;

function Choice<T extends string>({ name, options, value, onPick }: { name: string; options: readonly (readonly [T, string])[]; value: T; onPick: (value: T) => void }) {
  return (
    <div class="choice">
      <span>{name}</span>
      <fieldset class="segmented" aria-label={name}>
        {options.map(([id, label]) => (
          <label key={id}><input type="radio" class="hidden" name={name} checked={value === id} onChange={() => onPick(id)} />{label}</label>
        ))}
      </fieldset>
    </div>
  );
}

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
  marks: readonly Mark[];
  /** 有譯文的段落一律顯示中文。 */
  showZh: boolean;
  onHard: (index: number) => void;
}

function Paragraph({ block, index, note, state, selection, marks, showZh, onHard }: BlockProps) {
  const [open, setOpen] = useState(false);
  const Tag = block.kind === 'heading' ? 'h3' : 'p';
  return (
    <>
    <Tag data-block={index} data-state={state === 'loading' ? 'loading' : undefined}>
      {segments(block.text, note, selection, marks).map((segment) => (
        <>
          <span data-start={segment.start} data-word={segment.level} data-line={segment.line?.colour} data-shape={segment.line?.shape} data-noted={segment.line?.note && segment.line.end === segment.start + segment.text.length ? '' : undefined} class={`${segment.key ? 'key' : ''} ${segment.selected ? 'selected' : ''} ${segment.term ? 'term' : ''}`}>{segment.text}</span>
          {segment.hard !== undefined && <button type="button" class="hard" data-level={note!.hard[segment.hard]!.level} onClick={() => onHard(segment.hard!)}>難句{note!.hard[segment.hard]!.level && ` ${note!.hard[segment.hard]!.level}`}</button>}
        </>
      ))}
      {block.zh && !showZh && <button type="button" class="zh-toggle" aria-label="這段的中文" aria-expanded={open} onClick={() => setOpen(!open)}>中</button>}
    </Tag>
    {!block.zh && block.kind === 'text' && <LocalZh text={block.text} label="翻譯這段" />}
    {block.zh && (open || showZh) && <p class="translation" lang="zh-Hant-TW">{block.zh}</p>}
    </>
  );
}

/** 作者很多時只列前三位，全名寫在文末。 */
function byline(authors: string): string {
  const names = authors.split(', ');
  return names.length > 4 ? `${names.slice(0, 3).join(', ')} 等 ${names.length} 人` : authors;
}

function Credit({ text }: { text: TextInfo }) {
  const { source, url } = text.article!;
  const { name, licence, licenceUrl, notice } = SOURCE_INFO[source];
  return (
    <footer class="credit">
      {notice && <p lang="en">{notice}</p>}
      <p>
        作者：{text.author}。原文刊在 <a href={url} target="_blank" rel="noreferrer">{name}</a>，授權：
        {licenceUrl ? <a href={licenceUrl} target="_blank" rel="noreferrer">{licence}</a> : licence}。這裡略去圖片和參考文獻，中文譯文改成台灣用字，難字顏色由這個 app 加上。
      </p>
    </footer>
  );
}

export function Reader({ library, text, onClose }: { library: ReadyLibrary; text: TextInfo; onClose: () => void }) {
  const { db } = library;
  const last = text.chapterTitles.length - 1;
  const dialog = useRef<HTMLDialogElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [chapterIndex, setChapterIndex] = useState(text.place.chapter);
  const [chapter, setChapter] = useState<Chapter>();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [consent, setConsent] = useState(text.consent);
  const key = geminiKey.use();
  const { autoNotes, colourWords, colourFrom, showZh, textSize, textGap, textFace } = usePrefs();
  const { lines, draw, change, erase } = useLines(db, text.id);
  const [picked, setPicked] = useState<Piece[]>([]);
  /** 下方面板：全部的畫線，或剛畫好、等著寫筆記的那一條。 */
  const [panel, setPanel] = useState<'list' | { line: string } | null>(null);
  /** 拿起畫筆後，點和拖曳都是畫線，不查字。 */
  const [pen, setPen] = useState<Pen | null>(null);
  const holding = useRef(pen);
  holding.current = pen;
  const wide = useWide();
  const { article } = text;
  const { notes, states, ready, request, redo } = useNotes(db, text.id, text.title, chapterIndex, chapter);
  const active = Boolean(key) && consent;
  const record = useStudyTime(db, 'reading');
  const wordsRead = useMemo(() => new WordsRead(chapter?.blocks.map((block) => block.text) ?? []), [chapter]);

  // 等級表 74 KB，打開文章才載入
  const [levelOf, setLevelOf] = useState<(word: string) => CefrLevel | null>();
  useEffect(() => void import('../library/words').then((words) => setLevelOf(() => words.easiestLevelOf)), []);
  const plain = useMemo(() => {
    const blocks = chapter?.blocks ?? [];
    const terms = termMarks(blocks.map((block) => (block.kind === 'text' ? block.text : '')), article?.glossary ?? []);
    return blocks.map((block, index) => [...terms[index]!, ...(levelOf && colourWords && block.kind === 'text' ? levelMarks(block.text, levelOf, colourFrom) : [])]);
  }, [chapter, levelOf, colourWords, colourFrom]);
  const marks = useMemo<Mark[][]>(() => {
    const drawn = lines.filter((line) => line.chapter === chapterIndex);
    return plain.map((list, index) => [...list, ...drawn.filter((line) => line.block === index).map((line) => ({ start: line.start, end: line.end, line }))]);
  }, [plain, lines, chapterIndex]);
  const hasZh = chapter?.blocks.some((block) => block.zh) ?? false;

  useLayoutEffect(() => {
    dialog.current?.showModal();
    dialog.current?.focus();
    return stopSpeaking;
  }, []);

  useEffect(() => {
    let alive = true;
    setChapter(undefined);
    setSelection(null);
    setPicked([]);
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
          if (chapterIndex === last && visible.has(chapter.blocks.length - 1)) void finish(db, text.id, new Date());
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

  const drawing = useRef((_pieces: Piece[]) => {});
  drawing.current = (pieces) => pen && chapter && void draw(chapterIndex, chapter.blocks, pieces, pen.colour, pen.shape);

  // 長按或拖曳選了一段文字，就問要不要畫線。手機點按鈕時反白會先消失，所以晚一點才收起來
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const pieces = page.current ? pickedPieces(page.current) : [];
        if (holding.current) {
          if (pieces.length === 0) return;
          drawing.current(pieces);
          getSelection()?.removeAllRanges();
          return;
        }
        setPicked(pieces);
        if (pieces.length === 0) return;
        setSelection(null);
        setPanel(null);
      }, holding.current ? 600 : 250); // 手機要拉兩端的把手，多等一下再畫
    };
    document.addEventListener('selectionchange', update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('selectionchange', update);
    };
  }, []);

  const jump = (line: Line) => {
    setPanel({ line: line.id });
    if (line.chapter === chapterIndex) return page.current?.querySelector(`[data-block="${line.block}"]`)?.scrollIntoView();
    restore.current = line.block;
    setChapterIndex(line.chapter);
  };

  const onTap = (event: MouseEvent) => {
    if ((event.target as Element).closest('button') || !chapter) return;
    if (!getSelection()?.isCollapsed) return; // 正在選取文字
    setPanel(null);
    const hit = hitTest(event.clientX, event.clientY);
    const body = hit && chapter.blocks[hit.block]?.text;
    const word = hit && body && near(hit.node, hit.at, event.clientX, event.clientY) ? wordAt(body, hit.offset) : null;
    if (!hit || !body || !word) return setSelection(null);
    if (pen) {
      const drawn = lines.find((line) => line.chapter === chapterIndex && line.block === hit.block && line.start <= hit.offset && hit.offset < line.end);
      if (drawn) return setPanel({ line: drawn.id });
      const { start, end } = pen.unit === 'block' ? { start: 0, end: body.length } : sentenceAt(body, word.start);
      drawing.current([{ block: hit.block, start, end }]);
      return;
    }
    const { start, end } = unitAt(notes.get(hit.block), word.start) ?? marks[hit.block]?.find((mark) => mark.term && mark.start <= word.start && word.start < mark.end) ?? word;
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
  const lineHere = shown && lines.find((line) => line.chapter === chapterIndex && line.block === shown.block && line.start < shown.end && shown.start < line.end);
  const fresh = panel && panel !== 'list' ? lines.find((line) => line.id === panel.line) : undefined;
  const term = shown?.kind === 'word' ? marks[shown.block]?.find((mark) => mark.term && mark.start < shown.end && shown.start < mark.end)?.term : undefined;

  return (
    <dialog ref={dialog} tabindex={-1} class="reader" aria-label="閱讀" onClose={onClose}>
      <header>
        {last > 0 ? (
          <select aria-label="章節" value={chapterIndex} onChange={(event) => setChapterIndex(Number(event.currentTarget.value))}>
            {text.chapterTitles.map((title, index) => <option key={index} value={index}>{title}</option>)}
          </select>
        ) : <span />}
        <button type="button" class="quiet" aria-expanded={panel === 'list'} onClick={() => { setSelection(null); setPanel(panel === 'list' ? null : 'list'); }}>筆記{lines.length > 0 && ` ${lines.length}`}</button>
        <button type="button" class="quiet" aria-pressed={pen !== null} onClick={() => { setSelection(null); setPanel(null); setPen(pen ? null : { colour: 1, shape: 'mark', unit: 'sentence' }); }}>畫筆</button>
        <details class="adjust">
          <summary>調整</summary>
          <div>
            <div class="choice">
              <span>字體大小</span>
              <span class="steps">
                <button type="button" aria-label="字小一點" disabled={textSize <= 0} onClick={() => setPrefs({ textSize: textSize - 1 })}>A−</button>
                <button type="button" aria-label="字大一點" disabled={textSize >= SIZES.length - 1} onClick={() => setPrefs({ textSize: textSize + 1 })}>A＋</button>
              </span>
            </div>
            <Choice name="行距" options={GAPS} value={textGap} onPick={(value) => setPrefs({ textGap: value })} />
            <Choice name="字型" options={FACES} value={textFace} onPick={(value) => setPrefs({ textFace: value })} />
            <label class="switch">
              <input type="checkbox" role="switch" checked={colourWords} onChange={(event) => setPrefs({ colourWords: event.currentTarget.checked })} />
              <span>
                難字上色
                <span class="levels">{LEVELS.map((level) => <span key={level} data-word={level}>{level}</span>)}</span>
              </span>
            </label>
            {colourWords && <Choice name="從哪一級開始" options={LEVELS.map((level) => [level, level] as const)} value={colourFrom} onPick={(value) => setPrefs({ colourFrom: value })} />}
            {hasZh && (
              <label class="switch">
                <input type="checkbox" role="switch" checked={showZh} onChange={(event) => setPrefs({ showZh: event.currentTarget.checked })} />
                每段都顯示中文
              </label>
            )}
            {active && (
              <label class="switch">
                <input type="checkbox" role="switch" checked={autoNotes} onChange={(event) => setPrefs({ autoNotes: event.currentTarget.checked })} />
                邊讀邊用 Gemini 註解
              </label>
            )}
          </div>
        </details>
        <button type="button" class="quiet" onClick={() => dialog.current?.close()}>關閉</button>
      </header>
      <div ref={page} class="page" data-gap={textGap} data-face={textFace} style={{ '--text-size': `${SIZES[textSize] ?? SIZES[1]}rem` }} onClick={onTap}>
        <article lang="en">
          {chapterIndex === 0 && (
            <div class="masthead">
              <h2>{text.title}</h2>
              {article?.titleZh && <p class="title-zh" lang="zh-Hant-TW">{article.titleZh}</p>}
              {text.author && <p lang="zh-Hant-TW">{byline(text.author)}</p>}
              {article && <p lang="zh-Hant-TW">{SOURCE_INFO[article.source].name}　{article.date.replaceAll('-', '/')}　<a href={article.url} target="_blank" rel="noreferrer">看原文</a></p>}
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
              marks={marks[index] ?? []}
              showZh={showZh}
              onHard={(which) => {
                const hard = notes.get(index)!.hard[which]!;
                setPanel(null);
                setSelection({ kind: 'hard', block: index, start: hard.start, end: hard.end, hard, sentence: block.text.slice(hard.start, hard.end) });
              }}
            />
          ))}
        </article>
        {chapter && article && <Credit text={text} />}
        {chapter && chapterIndex < last && (
          <button type="button" class="next" onClick={() => setChapterIndex(chapterIndex + 1)}>下一章：{text.chapterTitles[chapterIndex + 1]}</button>
        )}
      </div>
      {picked.length > 0 ? (
        <section class="sheet pick" aria-label="畫線" onPointerDown={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()}>
          <span>畫線</span>
          <Colours onPick={(colour) => {
            const id = draw(chapterIndex, chapter!.blocks, picked, colour);
            getSelection()?.removeAllRanges();
            setPicked([]);
            setPanel(id ? { line: id } : null);
          }} />
        </section>
      ) : panel === 'list' ? (
        <LineList title={text.title} lines={lines} onJump={jump} onClose={() => setPanel(null)} />
      ) : fresh ? (
        <section class="sheet" aria-label="畫線">
          <button type="button" class="sheet-close quiet" onClick={() => setPanel(null)}>收起</button>
          <p class="line-quote" lang="en">{fresh.quote}</p>
          <LineEditor line={fresh} onChange={(next) => change(fresh.id, next)} onErase={() => { erase(fresh.id); setPanel(null); }} />
        </section>
      ) : pen ? (
        <PenBar pen={pen} onChange={setPen} onClose={() => setPen(null)} />
      ) : shown ? (
        <WordSheet
          library={library}
          from={{ title: text.article?.titleZh ?? text.title, ...(text.article?.topic && { topic: text.article.topic }) }}
          selection={shown}
          unit={unit}
          term={term}
          level={shown.kind === 'word' && !/\s/.test(shown.word) ? (levelOf?.(shown.word) ?? undefined) : undefined}
          note={notes.get(shown.block)}
          state={states.get(shown.block)}
          consent={consent}
          byGemini={text.id !== SAMPLE_ID}
          onConsent={agree}
          onRetry={() => request(shown.block, true)}
          onRedo={() => redo(shown.block)}
          onClose={() => setSelection(null)}
        >
          {lineHere ? (
            <LineEditor key={lineHere.id} line={lineHere} onChange={(next) => change(lineHere.id, next)} onErase={() => erase(lineHere.id)} />
          ) : (
            <div class="line-row">
              <span>這句畫線</span>
              <Colours onPick={(colour) => {
                const { start, end } = shown.kind === 'hard' ? shown : sentenceAt(chapter!.blocks[shown.block]!.text, shown.start);
                draw(chapterIndex, chapter!.blocks, [{ block: shown.block, start, end }], colour);
              }} />
            </div>
          )}
        </WordSheet>
      ) : wide && <LineList title={text.title} lines={lines} onJump={jump} />}
    </dialog>
  );
}
