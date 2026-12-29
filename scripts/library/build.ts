/**
 * 更新文章庫：到每個來源挑新文章，清理、檢查、分級後寫進 public/library/。
 * 用法：node scripts/library/build.ts [來源=篇數 …]，不寫就照每天的配額。
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { LibraryArticle, LibraryEntry, LibraryIndex, SourceId } from '../../src/library/types.ts';
import { collect, mergeIndex } from './collect.ts';
import { elife } from './elife.ts';
import type { Graded } from './grade.ts';
import { fym } from './fym.ts';
import { politeGet } from './get.ts';
import { gv } from './gv.ts';
import { choosePicture } from './pictures.ts';
import { horizon } from './horizon.ts';
import { scidev } from './scidev.ts';
import { sjk } from './sjk.ts';
import type { Source } from './source.ts';
import { voa } from './voa.ts';

const SOURCES: Record<SourceId, Source> = { voa, sjk, fym, elife, horizon, scidev, gv };
const DAILY: Record<SourceId, number> = { voa: 3, sjk: 1, fym: 2, elife: 1, horizon: 1, scidev: 1, gv: 1 };
/** 一篇約 12 KB，這麼多約 20 MB。 */
const LIMIT = 1500;

const LIBRARY = join(import.meta.dirname, '../../public/library');
const SKIPPED = join(import.meta.dirname, 'skipped.json');

const readJson = async <T>(file: string, fallback: T): Promise<T> => (existsSync(file) ? (JSON.parse(await readFile(file, 'utf8')) as T) : fallback);

function toEntry({ authors: _authors, url: _url, blocks: _blocks, glossary: _glossary, ...entry }: LibraryArticle): LibraryEntry {
  return entry;
}

const asked = process.argv.slice(2).map((item) => item.split('=') as [SourceId, string]);
const quotas = asked.length > 0 ? asked.map(([id, count]) => [id, Number(count)] as const) : (Object.entries(DAILY) as [SourceId, number][]);
const today = new Date().toISOString().slice(0, 10);

const index = await readJson<LibraryIndex>(join(LIBRARY, 'index.json'), { updated: '', articles: [] });
const skipped = await readJson<Record<string, string>>(SKIPPED, {});
const known = new Set([...index.articles.map(({ id }) => id), ...Object.keys(skipped)]);
const titles = new Set(index.articles.map(({ source, title }) => `${source} ${title}`));
const get = politeGet();

await mkdir(LIBRARY, { recursive: true });

/** 每張圖用過幾次，新文章才會挑沒用過的。 */
const used = new Map<string, number>();
for (const { pic } of index.articles) used.set(pic, (used.get(pic) ?? 0) + 1);
const illustrate = (article: Graded): LibraryArticle => {
  const pic = choosePicture({ title: article.title, text: article.blocks.map(({ text }) => text).join(' '), topic: article.topic }, used);
  used.set(pic, (used.get(pic) ?? 0) + 1);
  return { ...article, pic };
};

const results = await Promise.all(
  quotas.map(async ([id, quota]) => {
    const found = await collect(id, SOURCES[id], { quota, known, titles, get, today });
    const result = { ...found, articles: found.articles.map(illustrate) };
    for (const article of result.articles) {
      await writeFile(join(LIBRARY, `${article.id}.json`), JSON.stringify(article));
      console.log([`第 ${article.tier} 級`, article.words, article.topic, article.zh ? '中英' : '英文', article.id, article.title].join('\t'));
    }
    Object.assign(skipped, result.skipped);
    console.log(`${id}：收 ${result.articles.length} 篇，退 ${Object.keys(result.skipped).length} 篇`);
    // GitHub Actions 會把這種寫法標成黃色警告
    for (const error of result.errors) console.log(`::warning::${id} ${error}`);
    return result;
  }),
);

const fresh = results.flatMap(({ articles }) => articles);
const { articles, removed } = mergeIndex(index.articles, fresh.map(toEntry), LIMIT);
for (const id of removed) await rm(join(LIBRARY, `${id}.json`), { force: true });
await writeFile(join(LIBRARY, 'index.json'), JSON.stringify({ updated: today, articles } satisfies LibraryIndex));
await writeFile(SKIPPED, `${JSON.stringify(Object.fromEntries(Object.entries(skipped).sort(([a], [b]) => a.localeCompare(b))), null, 1)}\n`);
console.log(`文章庫共 ${articles.length} 篇，這次新增 ${fresh.length} 篇`);

// 全部來源都失敗，多半是網路或網站改版，讓工作亮紅燈
if (results.every(({ articles: list, errors }) => list.length === 0 && errors.length > 0)) process.exitCode = 1;
