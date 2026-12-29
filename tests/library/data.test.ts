import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { LibraryArticle, LibraryIndex } from '../../src/library/types';
import { TOPICS } from '../../src/types';

const DIR = new URL('../../public/library/', import.meta.url);
const read = <T>(name: string) => JSON.parse(readFileSync(new URL(name, DIR), 'utf8')) as T;

// 每天自動更新後也跑這一份，有問題就不會存檔
it('目錄和文章檔案對得起來，每篇都有作者、原文連結和內文', () => {
  const { articles } = read<LibraryIndex>('index.json');
  expect(readdirSync(DIR).filter((name) => name !== 'index.json').sort()).toEqual(articles.map(({ id }) => `${id}.json`).sort());
  const broken = articles.filter((entry) => {
    const { authors, url, blocks, glossary, ...rest } = read<LibraryArticle>(`${entry.id}.json`);
    const text = blocks.filter(({ kind }) => kind === 'text').length;
    return !authors || !url.startsWith('https://') || text < 3 || !Array.isArray(glossary) || !TOPICS.includes(entry.topic) || !existsSync(new URL(`../pics/${entry.pic}.webp`, DIR)) || JSON.stringify(rest) !== JSON.stringify(entry);
  });
  expect(broken.map(({ id }) => id)).toEqual([]);
});
