import type { Block } from './epub.ts';

export interface Span {
  text: string;
  start: number;
  end: number;
}

const TITLE_MAX = 90;

/** 貼上的文章：空行分段；第一行短又沒有句點時當標題。 */
export function parsePasted(input: string): { title: string; blocks: Block[] } {
  const source = input.replace(/\r\n?/g, '\n').trim();
  const hasBlankLines = /\n\s*\n/.test(source);
  const paragraphs = source
    .split(hasBlankLines ? /\n\s*\n/ : /\n/)
    // PDF 換行會把一個字拆成 experi-\nment
    .map((text) => text.replace(/([a-z])-\n([a-z])/g, '$1$2').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const first = paragraphs[0] ?? '';
  if (paragraphs.length > 1 && first.length <= TITLE_MAX && !/[.!?”"]$/.test(first)) {
    return { title: first, blocks: paragraphs.slice(1).map((text) => ({ kind: 'text', text })) };
  }
  const words = first.split(' ');
  return {
    title: words.length > 7 ? `${words.slice(0, 7).join(' ')}…` : first,
    blocks: paragraphs.map((text) => ({ kind: 'text', text })),
  };
}

const WORD = /[\p{L}\p{M}\p{N}]+(?:[’'‑-][\p{L}\p{M}\p{N}]+)*/gu;

/** 點到的字，含縮寫（didn’t）和連字號（well-known）。點在標點、空白或數字上回傳 null。 */
export function wordAt(text: string, offset: number): Span | null {
  for (const match of text.matchAll(WORD)) {
    const start = match.index;
    const end = start + match[0].length;
    if (start > offset) return null;
    if (offset <= end) return /\p{L}/u.test(match[0]) ? { text: match[0], start, end } : null;
  }
  return null;
}

/** 這些縮寫後面的句點不是句尾。 */
const ABBREVIATION = /(?:^|[\s(“"])(?:Dr|Mr|Mrs|Ms|Prof|St|Jr|Sr|vs|etc|e\.g|i\.e|cf|c|ca|No|Fig|Vol|pp?|[A-Z](?:\.[A-Z])*)\.\s*$/;
const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });

export function sentences(text: string): Span[] {
  const spans: Span[] = [];
  let start = 0;
  let pending = '';
  for (const { segment, index } of segmenter.segment(text)) {
    if (!pending) start = index;
    pending += segment;
    // 下一段以小寫開頭，或目前停在縮寫，就接著併
    const rest = text.slice(index + segment.length);
    if (rest && (ABBREVIATION.test(pending) || /^[\p{Ll}]/u.test(rest))) continue;
    const trimmed = pending.trimEnd();
    spans.push({ text: trimmed, start, end: start + trimmed.length });
    pending = '';
  }
  return spans;
}

/** 在句子之間切成每塊不超過 max 字元（單句超過就自成一塊）。 */
export function chunks(text: string, max: number): Span[] {
  const list: Span[] = [];
  for (const { start, end } of sentences(text)) {
    const last = list.at(-1);
    if (last && end - last.start <= max) list[list.length - 1] = { text: text.slice(last.start, end), start: last.start, end };
    else list.push({ text: text.slice(start, end), start, end });
  }
  return list;
}

export function sentenceAt(text: string, offset: number): Span {
  const spans = sentences(text);
  return spans.find((span) => offset <= span.end) ?? spans.at(-1) ?? { text, start: 0, end: text.length };
}
