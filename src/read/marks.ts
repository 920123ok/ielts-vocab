import type { CefrLevel } from '../library/words';
import type { Term } from '../library/types';
import type { Level, Mark } from './annotate';

const WORD = /[\p{L}\p{N}]+(?:['’ʼ‑-][\p{L}\p{N}]+)*/gu;
const HARD: ReadonlySet<string | null> = new Set<Level>(['B2', 'C1', 'C2']);

/** 標出 B2 以上的字。等級表另外載入，所以查法由外面傳進來。 */
export function levelMarks(text: string, levelOf: (word: string) => CefrLevel | null, from: Level = 'B2'): (Mark & { level: Level })[] {
  return [...text.matchAll(WORD)].flatMap((match) => {
    const level = levelOf(match[0]);
    return HARD.has(level) && level! >= from ? [{ start: match.index, end: match.index + match[0].length, level: level as Level }] : [];
  });
}

/** 作者解釋過的詞，全文只標第一次出現的地方。回傳每一段的標記。 */
export function termMarks(texts: readonly string[], glossary: readonly Term[]): Mark[][] {
  const marks: Mark[][] = texts.map(() => []);
  for (const term of glossary) {
    const escaped = term.term.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (!escaped) continue;
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?:e?s)?(?![\\p{L}\\p{N}])`, 'iu');
    for (const [block, text] of texts.entries()) {
      const match = pattern.exec(text);
      if (!match) continue;
      marks[block]!.push({ start: match.index, end: match.index + match[0].length, term });
      break;
    }
  }
  return marks;
}
