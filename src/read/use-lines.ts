import { useEffect, useRef, useState } from 'preact/hooks';
import type { Db } from '../db/db';
import type { Block } from './epub';
import { deleteLine, getLines, inOrder, lay, saveLines, type Colour, type Line, type Shape } from './lines';

export interface Piece {
  block: number;
  start: number;
  end: number;
}

/** 這篇文章的畫線和筆記，改了就存。 */
export function useLines(db: Db, text: string) {
  const [lines, setLines] = useState<readonly Line[]>([]);
  // 連續打字時畫面還沒重畫，一律接在最新的那份後面
  const latest = useRef(lines);
  const show = (next: readonly Line[]) => {
    latest.current = next;
    setLines(next);
  };
  useEffect(() => {
    let alive = true;
    void getLines(db, text).then((saved) => alive && show(saved));
    return () => {
      alive = false;
    };
  }, [text]);

  /** 跨段的選取一段畫一條。回傳最後一條，讓畫面接著問要不要寫筆記。 */
  const draw = (chapter: number, blocks: readonly Block[], pieces: readonly Piece[], colour: Colour, shape: Shape = 'mark'): string | null => {
    const added: Line[] = [];
    const gone: string[] = [];
    for (const piece of pieces) {
      const made = lay(latest.current, { id: crypto.randomUUID(), text, chapter, ...piece, quote: '', colour, shape, note: '', at: new Date() }, blocks[piece.block]!.text);
      if (!made.line.quote) continue;
      added.push(made.line);
      gone.push(...made.gone);
    }
    show([...latest.current.filter((line) => !gone.includes(line.id)), ...added].sort(inOrder));
    void saveLines(db, added, gone);
    return added.at(-1)?.id ?? null;
  };
  const change = (id: string, next: Partial<Pick<Line, 'colour' | 'shape' | 'note'>>) => {
    show(latest.current.map((line) => (line.id === id ? { ...line, ...next, at: new Date() } : line)));
    void saveLines(db, latest.current.filter((line) => line.id === id), []);
  };
  const erase = (id: string) => {
    show(latest.current.filter((line) => line.id !== id));
    void deleteLine(db, id);
  };
  return { lines, draw, change, erase };
}

/** 目前反白的範圍落在哪幾段的第幾個字元。 */
export function pickedPieces(root: Element): Piece[] {
  const picked = getSelection();
  if (!picked || picked.isCollapsed || picked.rangeCount === 0) return [];
  const range = picked.getRangeAt(0);
  if (!root.contains(range.startContainer) && !root.contains(range.endContainer)) return [];
  const pieces = new Map<number, Piece>();
  for (const span of root.querySelectorAll<HTMLElement>('[data-block] [data-start]')) {
    const node = span.firstChild;
    if (!(node instanceof Text) || !range.intersectsNode(node)) continue;
    const base = Number(span.dataset.start);
    const start = base + (range.startContainer === node ? range.startOffset : 0);
    const end = base + (range.endContainer === node ? range.endOffset : node.length);
    if (end <= start) continue;
    const block = Number(span.closest<HTMLElement>('[data-block]')!.dataset.block);
    const old = pieces.get(block);
    pieces.set(block, { block, start: Math.min(old?.start ?? start, start), end: Math.max(old?.end ?? end, end) });
  }
  return [...pieces.values()];
}
