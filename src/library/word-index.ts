import type { LibraryArticle } from './types.ts';
import { baseOf, levelOf } from './words.ts';

/** 每個值得學的字出現在哪幾篇文章；建置時做好，用到才下載。 */
export interface WordIndex {
  ids: string[];
  /** 原形 → ids 的第幾篇。 */
  words: Record<string, number[]>;
}

export function buildWordIndex(articles: readonly Pick<LibraryArticle, 'id' | 'blocks'>[]): WordIndex {
  const words = new Map<string, number[]>();
  articles.forEach(({ blocks }, index) => {
    const own = new Set(blocks.flatMap((block) => block.text.match(/[a-z]+(?:-[a-z]+)*/g) ?? []).filter((word) => {
      const level = levelOf(word);
      return word.length > 3 && level !== 'A1' && level !== 'A2';
    }).map(baseOf));
    for (const word of own) words.set(word, [...(words.get(word) ?? []), index]);
  });
  return { ids: articles.map(({ id }) => id), words: Object.fromEntries(words) };
}

export interface Match {
  id: string;
  /** 這一組裡有哪些字出現在文章裡。 */
  words: string[];
}

/** 用到最多字的文章排前面；preferred 是同主題的文章，字數一樣時優先。 */
export function articlesWith(index: WordIndex, words: readonly string[], preferred: ReadonlySet<string> = new Set()): Match[] {
  const found = new Map<number, string[]>();
  for (const word of words) {
    const key = baseOf(word.toLowerCase());
    const stem = key.replace(/e$/, '');
    // 分級表沒收的字，文章裡的變化形沒辦法還原，從這邊反過來猜
    const forms = [key, `${key}s`, `${key}es`, key.replace(/y$/, 'ies'), `${stem}ed`, `${stem}ing`];
    const at = new Set(forms.flatMap((form) => (Object.hasOwn(index.words, form) ? index.words[form]! : [])));
    for (const article of at) found.set(article, [...(found.get(article) ?? []), word]);
  }
  return [...found]
    .map(([at, own]) => ({ id: index.ids[at]!, words: own }))
    .sort((a, b) => b.words.length - a.words.length || Number(preferred.has(b.id)) - Number(preferred.has(a.id)));
}
