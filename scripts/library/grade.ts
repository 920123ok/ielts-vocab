import { difficulty, tierOf } from '../../src/library/difficulty.ts';
import type { LibraryArticle, SourceId } from '../../src/library/types.ts';
import { levelOf } from '../../src/library/words.ts';
import type { Raw } from './source.ts';
import { topicOf } from '../../src/library/topics.ts';

/** 不收這篇，以後也不用再抓。 */
export class Rejected extends Error {}

const MIN_WORDS = 200;
const MAX_WORDS = 2600;

/** 不適合放進文章庫的原因；沒問題回傳 null。 */
export function problem(raw: Raw): string | null {
  if (!raw.title) return '少了標題';
  if (!raw.authors) return '少了作者';
  if (!raw.date) return '少了日期';
  const paragraphs = raw.blocks.filter((block) => block.kind === 'text').map((block) => block.text);
  const text = paragraphs.join('\n');
  const words = text.split(/\s+/).length;
  if (words < MIN_WORDS || paragraphs.length < 3) return '太短';
  if (words > MAX_WORDS) return '太長';
  if (/\ufffd|â€|Ã[\u0080-\u00bf]|\p{Co}/u.test(text)) return '亂碼';
  // 沒有連字號又超過 18 個字母，字表也不認得，多半是 PDF 掉了空格
  const glued = (text.match(/\b[a-z]{19,}\b/gi) ?? []).filter((word) => !levelOf(word));
  if (glued.length > 1) return '字黏在一起';
  const broken = paragraphs.filter((paragraph) => !/[.!?:;…)”"’'\]]$/.test(paragraph));
  if (broken.length > 3 && broken.length / paragraphs.length > 0.2) return '段落殘缺';
  return null;
}

/** 還沒配圖的文章。 */
export type Graded = Omit<LibraryArticle, 'pic'>;

/** 分級並補上清單需要的欄位；品質不合格時丟出原因。 */
export function grade(source: SourceId, id: string, raw: Raw, added: string): Graded {
  const reason = problem(raw);
  if (reason) throw new Rejected(reason);
  const { title, titleZh, authors, date, url, blocks, glossary, hint } = raw;
  const text = blocks.filter((block) => block.kind === 'text').map((block) => block.text).join('\n');
  const { score, words } = difficulty(text);
  const translated = blocks.filter((block) => block.zh).length / blocks.length > 0.6;
  return {
    id,
    source,
    title,
    ...(translated && titleZh ? { titleZh } : {}),
    date,
    added,
    topic: topicOf(title, text, hint),
    tier: tierOf(score),
    score: Math.round(score * 100) / 100,
    words,
    ...(translated ? { zh: true as const } : {}),
    authors,
    url,
    blocks,
    glossary,
  };
}
